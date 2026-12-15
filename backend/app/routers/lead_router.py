from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from app.core.database import get_db
from app.schemas.lead import LeadOut, LeadListItem, LeadCreate, LeadUpdate
from app.schemas.lead_detail import LeadDetailResponse, ScoreFactor
from app.crud import lead_crud
from app.models.unstructured_analysis import UnstructuredAnalysis
from app.models.lead_score import LeadScore
from app.services.transcription_analyzer_langchain import analyze_transcription_gemini
from app.services.lead_scorer import calculate_lead_score, compute_score, priority_for, score_factors
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/leads", tags=["Leads"])

@router.get("/", response_model=list[LeadListItem])
async def get_leads(db: AsyncSession = Depends(get_db)):
    return await lead_crud.get_all_leads(db)

@router.get("/{lead_id}", response_model=LeadOut)
async def get_lead(lead_id: int, db: AsyncSession = Depends(get_db)):
    lead = await lead_crud.get_lead(db, lead_id)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead

@router.get("/{lead_id}/details", response_model=LeadDetailResponse)
async def get_lead_details(lead_id: int, db: AsyncSession = Depends(get_db)):
    """
    Get lead details with all relationships.
    No automatic analysis - use POST /leads/{lead_id}/analyze to trigger analysis.
    """
    logger.info(f"📊 Fetching details for lead_id={lead_id}")
    
    lead = await lead_crud.get_lead_with_details(db, lead_id)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    detail = LeadDetailResponse.model_validate(lead)
    detail.lead_score = await db.scalar(
        select(LeadScore.score)
        .where(LeadScore.lead_id == lead_id)
        .order_by(LeadScore.version.desc(), LeadScore.id.desc())
        .limit(1)
    )
    detail.priority = priority_for(detail.lead_score)

    analyzed = [call for call in lead.call_logs if call.unstructured_analyses]
    if analyzed and detail.lead_score is not None:
        call = max(analyzed, key=lambda call: call.call_date)
        analysis = max(call.unstructured_analyses, key=lambda analysis: analysis.id)
        # The lead can change after it was scored, and then today's parts would not explain the saved score
        if abs(compute_score(lead, call, analysis)[0] - detail.lead_score) < 0.1:
            detail.score_breakdown = [
                ScoreFactor(label=label, points=points, most=most)
                for label, points, most in score_factors(lead, call, analysis)
            ]
    return detail


@router.post("/{lead_id}/analyze")
async def analyze_lead(lead_id: int, db: AsyncSession = Depends(get_db)):
    """
    Manually trigger analysis and scoring for a lead.
    Analyzes all unanalyzed calls and calculates/updates lead score.
    """
    logger.info(f"🤖 Manual analysis triggered for lead_id={lead_id}")
    
    status = {
        "lead_id": lead_id,
        "has_calls": False,
        "total_calls": 0,
        "analyzed_calls": 0,
        "newly_analyzed": 0,
        "analysis_errors": [],
        "has_score": False,
        "score_value": None,
        "newly_scored": False,
        "actions_taken": [],
        "success": True
    }
    
    # Get lead with all relationships
    lead = await lead_crud.get_lead_with_details(db, lead_id)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    
    # Check if lead has calls
    if not lead.call_logs or len(lead.call_logs) == 0:
        logger.info(f"ℹ️ Lead {lead_id} has no calls yet")
        status["actions_taken"].append("No calls found - nothing to analyze")
        status["success"] = False
        return status
    
    status["has_calls"] = True
    status["total_calls"] = len(lead.call_logs)
    
    # Count already analyzed calls
    already_analyzed = sum(1 for call in lead.call_logs if call.unstructured_analyses and len(call.unstructured_analyses) > 0)
    status["analyzed_calls"] = already_analyzed
    
    # Analyze unanalyzed calls
    calls_to_analyze = []
    for call in lead.call_logs:
        if call.transcription and (not call.unstructured_analyses or len(call.unstructured_analyses) == 0):
            calls_to_analyze.append(call)
    
    if calls_to_analyze:
        logger.info(f"🤖 Analyzing {len(calls_to_analyze)} unanalyzed calls for lead {lead_id}")
        status["actions_taken"].append(f"Started analyzing {len(calls_to_analyze)} calls")
        
        for call in calls_to_analyze:
            try:
                logger.info(f"  → Analyzing call {call.id}")
                await analyze_transcription_gemini(call.id, call.transcription, db)
                logger.info(f"  ✅ Call {call.id} analyzed successfully")
                status["newly_analyzed"] += 1
            except Exception as e:
                error_msg = f"Call {call.id} failed: {str(e)}"
                logger.error(f"  ❌ {error_msg}")
                status["analysis_errors"].append(error_msg)
                status["success"] = False
        
        status["analyzed_calls"] = already_analyzed + status["newly_analyzed"]
        status["actions_taken"].append(f"Successfully analyzed {status['newly_analyzed']} new calls")
    else:
        logger.info(f"✅ All calls for lead {lead_id} are already analyzed")
        status["actions_taken"].append("All calls already analyzed - skipped analysis")
    
    # Calculate/update score
    score_result = await db.execute(
        select(LeadScore)
        .where(LeadScore.lead_id == lead_id)
        .order_by(LeadScore.version.desc(), LeadScore.id.desc())
        .limit(1)
    )
    existing_score = score_result.scalar_one_or_none()
    
    logger.info(f"📈 Calculating score for lead {lead_id}")
    try:
        score_data = await calculate_lead_score(lead_id, db)
        
        if "error" not in score_data:
            score, version = score_data["score"], score_data["version"]
            logger.info(f"✅ Lead {lead_id} scored: {score} (Version {version})")
            status["has_score"] = True
            status["score_value"] = score
            status["newly_scored"] = True
            status["score_version"] = version
            if existing_score:
                status["actions_taken"].append(f"Updated lead score from {existing_score.score} (v{existing_score.version}) to {score} (v{version})")
            else:
                status["actions_taken"].append(f"Calculated new lead score: {score} (v{version})")
        else:
            logger.warning(f"⚠️ Scoring returned error: {score_data['error']}")
            status["actions_taken"].append(f"Scoring failed: {score_data['error']}")
            status["success"] = False
    except Exception as e:
        logger.error(f"❌ Failed to score lead {lead_id}: {str(e)}")
        status["actions_taken"].append(f"Scoring error: {str(e)}")
        status["success"] = False
    
    return status

@router.get("/{lead_id}/score-history")
async def get_lead_score_history(lead_id: int, db: AsyncSession = Depends(get_db)):
    """
    Get the complete scoring history for a lead with version tracking.
    Returns all scores ordered by version (newest first).
    """
    logger.info(f"📊 Fetching score history for lead_id={lead_id}")
    
    # Get lead to verify it exists
    from app.models.lead import Lead
    lead_result = await db.execute(
        select(Lead).where(Lead.id == lead_id)
    )
    lead = lead_result.scalar_one_or_none()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    
    # Get all scores for this lead ordered by version (newest first)
    scores_result = await db.execute(
        select(LeadScore)
        .where(LeadScore.lead_id == lead_id)
        .order_by(LeadScore.version.desc(), LeadScore.id.desc())
    )
    scores = scores_result.scalars().all()
    
    if not scores:
        return {
            "lead_id": lead_id,
            "lead_name": lead.name,
            "total_versions": 0,
            "current_score": None,
            "score_history": []
        }
    
    # Format score history
    score_history = []
    for score in scores:
        score_history.append({
            "id": score.id,
            "version": score.version,
            "score": score.score,
            "reason": score.reason,
            "total_calls_analyzed": score.total_calls_analyzed,
            "call_ids_snapshot": score.call_ids_snapshot or [],
            "created_at": score.created_at,
            "last_updated": score.last_updated
        })
    
    return {
        "lead_id": lead_id,
        "lead_name": lead.name,
        "total_versions": len(scores),
        "current_score": score_history[0] if score_history else None,
        "score_history": score_history
    }

@router.post("/", response_model=LeadOut)
async def create_lead(lead_data: LeadCreate, db: AsyncSession = Depends(get_db)):
    return await lead_crud.create_lead(db, lead_data)

@router.put("/{lead_id}", response_model=LeadOut)
async def update_lead(lead_id: int, lead_data: LeadUpdate, db: AsyncSession = Depends(get_db)):
    updated = await lead_crud.update_lead(db, lead_id, lead_data)
    if not updated:
        raise HTTPException(status_code=404, detail="Lead not found")
    return updated

@router.delete("/{lead_id}")
async def delete_lead(lead_id: int, db: AsyncSession = Depends(get_db)):
    deleted = await lead_crud.delete_lead(db, lead_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"message": "Lead deleted successfully"}
