from sqlalchemy import func
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.lead import Lead
from app.models.call_log import CallLog
from app.models.unstructured_analysis import UnstructuredAnalysis
from app.models.lead_score import LeadScore

HOT_SCORE = 70
WARM_SCORE = 40


def priority_for(score):
    """The only definition of hot, warm and cold. None means not scored yet."""
    if score is None:
        return None
    return "hot" if score >= HOT_SCORE else "warm" if score >= WARM_SCORE else "cold"


def score_factors(lead: Lead, call: CallLog, analysis: UnstructuredAnalysis):
    """The scoring formula as (label, points, most points possible)."""
    sentiment = {"positive": 10, "neutral": 5, "negative": -5}.get((analysis.sentiment or "").lower(), 0)
    intent = {"strong": 15, "moderate": 7, "weak": 0}.get((analysis.intent_strength or "").lower(), 0)
    return [
        ("Chance to convert", (analysis.conversion_probability or 0) * 0.4, 40),
        ("Intent to buy", intent, 15),
        ("Credit score", (lead.credit_score or 0) / 850 * 10, 10),
        ("Interest level", lead.interest_level or 0, 10),
        ("Mood of the call", sentiment, 10),
        ("Clarity", analysis.clarity_score or 0, 10),
        ("Empathy", analysis.empathy_score or 0, 10),
        ("Cooperation", (analysis.cooperation_index or 0) * 10, 10),
        ("Call length", 5 if (call.duration_minutes or 0) > 10 else 2, 5),
        ("Lead status", 5 if (lead.status or "").lower() in ("qualified", "active") else 0, 5),
    ]


def compute_score(lead: Lead, call: CallLog, analysis: UnstructuredAnalysis):
    """Returns (score from 0 to 100, reason) and saves nothing."""
    factors = score_factors(lead, call, analysis)
    points = sum(factor[1] for factor in factors)
    most = sum(factor[2] for factor in factors)
    score = max(0, min(100, round(points / most * 100, 2)))

    reason = (
        f"Calculated from intent={analysis.intent_strength}, "
        f"sentiment={analysis.sentiment}, clarity={analysis.clarity_score}, "
        f"credit={lead.credit_score}, cooperation={analysis.cooperation_index}"
    )
    return score, reason


async def calculate_lead_score(lead_id: int, db: AsyncSession):
    """
    Combines structured (Lead, CallLog) + unstructured (Gemini Analysis)
    data to compute a final conversion score between 0–100.

    Saves the score as a new version, so callers must not save it again.
    """

    print(f"\n[DEBUG] 🧮 Starting lead score calculation for lead_id={lead_id}")

    # The latest analyzed call, so a newer call still waiting for analysis does not block scoring
    latest = await db.execute(
        select(CallLog, UnstructuredAnalysis)
        .join(UnstructuredAnalysis, UnstructuredAnalysis.call_id == CallLog.id)
        .where(CallLog.lead_id == lead_id)
        .order_by(CallLog.call_date.desc(), UnstructuredAnalysis.id.desc())
        .limit(1)
    )
    row = latest.first()
    if not row:
        print(f"[DEBUG] ❌ No analyzed calls found for lead_id={lead_id}")
        return {"error": "No analyzed calls found for this lead."}
    call, analysis = row
    print(f"[DEBUG] ✅ Scoring from call_id={call.id} (duration={call.duration_minutes} mins)")

    # Locked so two scorings of the same lead cannot get the same version number
    lead = await db.get(Lead, lead_id, with_for_update=True)
    if not lead:
        print(f"[DEBUG] ❌ No lead found for ID={lead_id}")
        return {"error": "Lead not found."}

    score, reason = compute_score(lead, call, analysis)

    # -----------------------------
    # 4️⃣ Save as a new version
    # -----------------------------
    latest_version = await db.scalar(
        select(func.max(LeadScore.version)).where(LeadScore.lead_id == lead_id)
    )
    analyzed_calls = await db.execute(
        select(CallLog.id)
        .where(CallLog.lead_id == lead_id, CallLog.unstructured_analyses.any())
        .order_by(CallLog.id)
    )
    call_ids = list(analyzed_calls.scalars())

    new_score = LeadScore(
        lead_id=lead_id,
        officer_id=call.officer_id,
        score=score,
        reason=reason,
        version=(latest_version or 0) + 1,
        total_calls_analyzed=len(call_ids),
        call_ids_snapshot=call_ids,
    )
    db.add(new_score)
    await db.commit()
    print(f"[DEBUG] ✅ Lead score successfully saved for lead_id={lead_id}")

    return {
        "lead_id": lead_id,
        "call_id": call.id,
        "officer_id": call.officer_id,
        "score": score,
        "reason": reason,
        "lead_score_id": new_score.id,
        "version": new_score.version
    }
