"""
Add made-up customers with calls, analyses and scores, for trying the app at scale.

Everything is invented and runs offline (no Gemini). Mock leads have the source
"Mock data" and mock analyses the model name "mock". Scores use the app's own
formula. Runs once: it stops if mock leads already exist.

Usage:
    python generate_mock_data.py
"""
import asyncio
import contextlib
import io
import random
from datetime import datetime, timedelta

from sqlalchemy import func
from sqlalchemy.future import select

from app.core.database import AsyncSessionLocal, engine
from app.models import CallLog, Lead, LeadScore, Officer, UnstructuredAnalysis
from app.services.lead_scorer import compute_score
from app.services.transcript_metrics_calculator import calculate_transcript_metrics

CUSTOMERS = 1200
SOURCE = "Mock data"

FIRST = """Aarav Aisha Alejandro Amelia Anika Antonio Ava Beatriz Camila Chidi Chloe Daniel Deepa Diego Elif Emeka
Emma Ethan Fatima Felix Gabriela Hana Hassan Helena Ibrahim Isla Ivan Jasmine Joao Julia Kenji Kofi Layla Leo Lucia
Marcus Maya Mei Mohammed Nina Omar Priya Rafael Rohan Sara Sofia Tariq Thomas Valentina Zainab""".split()
LAST = """Adeyemi Ahmed Andersson Banerjee Bauer Bennett Campbell Castillo Chen Costa Davies Desai Dubois Evans
Fernandez Fischer Garcia Gupta Hansen Hughes Iyer Jensen Joshi Kaur Khan Kim Kowalski Lopez Martin Mensah Mitchell
Moreno Mwangi Nguyen Nowak Okafor Patel Pereira Rao Roberts Romano Sharma Silva Singh Sato Torres Turner Walsh Wong
Yilmaz""".split()
OFFICERS = """Aditi Bose|Brandon Lewis|Celine Marchand|Dominic Pratt|Esther Njoroge|Gavin Sutherland
Harini Pillai|Isaac Feldman|Jade Morrison|Karan Bedi|Lucas Almeida|Miriam Katz""".replace("\n", "|").split("|")
REGIONS = ["North", "South", "East", "West"]

# purpose, smallest and largest amount, years
LOANS = {
    "Home Loan": (["buy our first home", "move to a bigger house", "refinance my current mortgage"], 120, 650, [15, 20, 30]),
    "Personal Loan": (["consolidate my credit cards", "cover a medical bill", "pay for a wedding"], 3, 45, [2, 3, 5]),
    "Auto Loan": (["buy a used car", "replace my old van", "buy an electric car"], 8, 60, [3, 5, 6]),
    "Business Loan": (["open a second shop", "buy new equipment", "cover stock before the busy season"], 20, 300, [3, 5, 7]),
}
# short name, what the customer says, how the agent answers
CONCERNS = [
    ("interest rate", "The rate is higher than what another bank offered me.", "I can check whether you qualify for a lower rate if you send me that offer."),
    ("processing fee", "I was surprised by the processing fee. Nobody mentioned it before.", "I understand. I can ask for that fee to be reduced and confirm it in writing."),
    ("monthly payment", "The monthly payment looks tight for our budget.", "We could spread it over a longer term, which lowers the payment but adds interest overall."),
    ("paperwork", "Last time I applied, the paperwork took weeks.", "I will send one short list, and you can upload everything online."),
    ("credit history", "I missed a couple of payments last year and I am worried that counts against me.", "It does matter, but a steady income since then helps. I can check without affecting your score."),
    ("early repayment terms", "Is there a penalty if I pay it off early?", "There is no penalty after the first year, and I will show you where that is written."),
]
OPENINGS = [
    "Thanks for taking my call. Is now a good time to talk?",
    "I am calling about the loan enquiry you sent us.",
    "I wanted to follow up and see where things stand.",
]
# customer mood, customer decision, agent close, next step for the officer
OUTCOMES = {
    "strong": [
        ("This sounds good to me.", "I would like to go ahead. What do you need from me?", "Great, I will send the application link today.", "Send the application link today and confirm the documents needed."),
        ("That is clearer than what other banks told me.", "Can we start the application this week?", "Yes, I will book a time for us to complete it together.", "Book a call this week to complete the application."),
    ],
    "moderate": [
        ("That helps, but I need to think about it.", "Can you send me the numbers so I can compare them?", "Of course, I will email a written quote today.", "Email a written quote and call back in three days."),
        ("It could work for us.", "I want to talk to my partner before I decide.", "That makes sense. I will call you later this week.", "Call back later this week once they have talked it over."),
    ],
    "weak": [
        ("I am not sure this is right for me.", "I am only looking around for now.", "No problem. I will send some general information.", "Send general information and check in next month."),
        ("Honestly, this is more than I expected.", "I do not think I will go ahead at the moment.", "I understand. You can call me if things change.", "No action now. Check in again in two months."),
    ],
}
EMOTIONS = {
    "positive": ["hopeful", "relieved", "confident"],
    "neutral": ["curious", "calm", "cautious"],
    "negative": ["frustrated", "worried", "sceptical"],
}


def clamp(value, low, high):
    return max(low, min(high, value))


def make_call(rng, lead, officer, warmth, number, call_date, need, analyzed):
    """One call whose transcript and analysis agree. warmth runs from 0 (cold) to 1 (keen)."""
    conversion = round(clamp(warmth * 100 + rng.gauss(0, 6), 3, 97))
    intent = "strong" if conversion >= 65 else "moderate" if conversion >= 35 else "weak"
    mood = conversion + rng.gauss(0, 14)
    sentiment = "positive" if mood >= 60 else "neutral" if mood >= 32 else "negative"
    concern, worry, answer = rng.choice(CONCERNS)
    feeling, decision, close, next_step = rng.choice(OUTCOMES[intent])
    purpose, amount, years = need
    customer, agent = lead.name.split()[0], officer.name.split()[0]
    product = lead.lead_type.lower()
    lines = [
        ("Agent", f"Hello {customer}, this is {agent} from the {product} team. {rng.choice(OPENINGS)}"),
        ("Customer", f"Hi {agent}, yes, that is fine."),
        ("Agent", "Could you remind me what the loan is for?" if number else "What would you like to use the loan for?"),
        ("Customer", f"I want to {purpose}. I am thinking of about ${amount:,}."),
        ("Agent", f"Thank you. For ${amount:,} over {years} years, the rate would depend on your credit and income."),
        ("Customer", worry),
        ("Agent", answer),
        ("Customer", feeling),
        ("Agent", "Is there anything else you would like me to explain?"),
        ("Customer", decision),
        ("Agent", f"{close} Thank you for your time, {customer}."),
        ("Customer", "Thanks, bye."),
    ]
    text = "\n".join(f"{who}: {line}" for who, line in lines)
    call = CallLog(
        officer=officer, call_date=call_date, created_at=call_date, channel="Phone",
        duration_minutes=round(clamp(rng.gauss(6 + warmth * 8, 3), 2, 28)), transcription=text,
    )
    if not analyzed:
        return call

    def score(base):  # 0 to 10, higher for keener customers
        return round(clamp(base + warmth * 4 + rng.gauss(0, 0.8), 1, 10), 1)

    emotion, second = rng.sample(EMOTIONS[sentiment], 2)
    strength = round(rng.uniform(0.5, 0.8), 2)
    call.unstructured_analyses.append(UnstructuredAnalysis(
        model_name="mock",
        created_at=call_date + timedelta(hours=1),
        sentiment=sentiment,
        tone=rng.choice(["professional", "friendly"] if sentiment != "negative" else ["professional", "casual"]),
        intent_type="application" if intent == "strong" else "followup" if number else "inquiry",
        intent_strength=intent,
        decision_stage="action" if conversion >= 80 else "decision" if conversion >= 60 else "consideration" if conversion >= 30 else "awareness",
        conversion_probability=conversion,
        summary_ai=f"{customer} wants a {product} of about ${amount:,} to {purpose}. Their main concern was the {concern}. {next_step}".replace(" my ", " their ").replace(" our ", " their "),
        outcome_classification="Resolved" if intent == "strong" else "Unresolved",
        topics_discussed=[product, concern],
        speech_acts=["request", "offer", "confirmation" if intent == "strong" else "rejection" if intent == "weak" else "request"],
        discourse_relations=["Turn 7 answers Turn 6"],
        framing_style=rng.choice(["benefit emphasis", "neutral", "problem-focused"]),
        themes=[f"{product} needs", concern],
        highlights=[f"Turn 6: customer raises the {concern}", "Turn 10: customer says what they want to do next"],
        pain_points=f"Concerned about the {concern}.",
        objections=worry,
        clarity_score=score(3.8),
        trust_score=score(3),
        empathy_score=score(3),
        emotion_profile={emotion: strength, second: round(1 - strength, 2)},
        dominant_emotion=emotion,
        next_actions=next_step,
        followup_priority={"strong": "High", "moderate": "Medium", "weak": "Low"}[intent],
        cooperation_index=round(clamp(0.3 + warmth * 0.6 + rng.gauss(0, 0.08), 0, 1), 2),
        response_latency=round(rng.uniform(0.4, 2.5), 1),
        confidence=round(rng.uniform(0.7, 0.97), 2),
        **calculate_transcript_metrics(text),
    ))
    return call


def build_records(count=CUSTOMERS, seed=11):
    rng = random.Random(seed)
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    loan_types = list(LOANS)
    officers = [
        Officer(name=name, region=REGIONS[i % 4], specialty=loan_types[i % 4], experience_years=rng.randint(1, 18))
        for i, name in enumerate(OFFICERS)
    ]
    names = rng.sample([f"{first} {last}" for first in FIRST for last in LAST], count)
    leads = []
    for i, name in enumerate(names):
        warmth = rng.betavariate(2, 3)
        loan_type = rng.choices(loan_types, [35, 30, 22, 13])[0]
        purposes, low, high, terms = LOANS[loan_type]
        need = rng.choice(purposes), rng.randint(low, high) * 1000, rng.choice(terms)
        officer = rng.choice([o for o in officers if o.specialty == loan_type])
        call_days = sorted(rng.sample(range(1, 90), rng.choices(range(5), [6, 34, 32, 18, 10])[0]), reverse=True)
        lead = Lead(
            name=name,
            email=f"{name.lower().replace(' ', '.')}@example.com",
            phone=f"({201 + i // 100}) 555-01{i % 100:02d}",
            credit_score=None if rng.random() < 0.04 else round(clamp(rng.gauss(590 + warmth * 170, 55), 450, 840)),
            interest_level=round(clamp(warmth * 10 + rng.gauss(0, 1.3), 0, 10)),
            source=SOURCE,
            status=rng.choices(["Qualified", "Active", "Pending"], [warmth * 60, 45, (1 - warmth) * 45])[0],
            lead_type=loan_type,
            created_at=today - timedelta(days=(call_days[0] if call_days else 0) + rng.randint(1, 20)),
        )
        drift = rng.gauss(0.03, 0.09)  # some customers warm up from call to call, others cool down
        newest_unanalyzed = rng.random() < 0.08
        scored_calls = []
        for number, days_ago in enumerate(call_days):
            call_date = today - timedelta(days=days_ago) + timedelta(minutes=rng.randint(9 * 60, 17 * 60))
            analyzed = not (newest_unanalyzed and number == len(call_days) - 1)
            level = clamp(warmth + drift * number, 0.02, 0.98)
            call = make_call(rng, lead, officer, level, number, call_date, need, analyzed)
            lead.call_logs.append(call)
            lead.last_contact_date = call_date.date()
            if analyzed:
                scored_calls.append(call)
                score, reason = compute_score(lead, call, call.unstructured_analyses[0])
                scored_at = call_date + timedelta(hours=1)
                lead.lead_scores.append(LeadScore(
                    officer=officer, score=score, reason=reason, version=len(scored_calls),
                    total_calls_analyzed=len(scored_calls), created_at=scored_at, last_updated=scored_at,
                ))
        leads.append(lead)
    return officers, leads


async def generate():
    engine.echo = False
    async with AsyncSessionLocal() as db:
        if await db.scalar(select(func.count(Lead.id)).where(Lead.source == SOURCE)):
            print("Mock customers already exist, so nothing was added.")
        else:
            # The scoring formula prints every step
            with contextlib.redirect_stdout(io.StringIO()):
                officers, leads = build_records()
            histories = [(list(lead.call_logs), list(lead.lead_scores)) for lead in leads]
            call_count = sum(len(calls) for calls, _ in histories)
            score_count = sum(len(scores) for _, scores in histories)
            db.add_all([*officers, *leads])
            await db.flush()  # gives every call its id
            for calls, scores in histories:
                call_ids = [call.id for call in calls]
                for score in scores:
                    score.call_ids_snapshot = call_ids[:score.version]
            await db.commit()
            print(f"Added {len(officers)} officers, {len(leads)} customers, {call_count} calls and {score_count} scores.")
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(generate())
