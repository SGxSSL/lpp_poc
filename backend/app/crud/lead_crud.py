from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload, joinedload
from app.models.lead import Lead
from app.models.call_log import CallLog
from app.models.lead_score import LeadScore
from app.models.officer import Officer
from app.schemas.lead import LeadCreate, LeadUpdate

def lead_rows():
    """Every lead once, with its current score, latest officer and number of calls waiting for analysis."""
    scores = select(
        LeadScore.lead_id,
        LeadScore.score,
        func.row_number().over(
            partition_by=LeadScore.lead_id,
            order_by=(LeadScore.version.desc(), LeadScore.id.desc())
        ).label("position")
    ).subquery()
    officers = (
        select(
            CallLog.lead_id,
            Officer.name.label("officer_name"),
            func.row_number().over(
                partition_by=CallLog.lead_id,
                order_by=(CallLog.call_date.desc(), CallLog.id.desc())
            ).label("position")
        )
        .join(Officer, Officer.id == CallLog.officer_id)
        .subquery()
    )
    waiting = (
        select(CallLog.lead_id, func.count(CallLog.id).label("calls_waiting"))
        .where(CallLog.transcription.is_not(None), CallLog.transcription != "", ~CallLog.unstructured_analyses.any())
        .group_by(CallLog.lead_id)
        .subquery()
    )
    return (
        select(
            *Lead.__table__.columns,
            scores.c.score.label("lead_score"),
            officers.c.officer_name,
            func.coalesce(waiting.c.calls_waiting, 0).label("calls_waiting"),
        )
        .outerjoin(scores, (scores.c.lead_id == Lead.id) & (scores.c.position == 1))
        .outerjoin(officers, (officers.c.lead_id == Lead.id) & (officers.c.position == 1))
        .outerjoin(waiting, waiting.c.lead_id == Lead.id)
    )

async def get_all_leads(db: AsyncSession):
    result = await db.execute(lead_rows().order_by(Lead.id))
    return result.all()

async def get_lead_with_details(db: AsyncSession, lead_id: int):
    # Query lead with related call logs, officer details, and unstructured analysis
    query = (
        select(Lead)
        .options(
            selectinload(Lead.call_logs),
            selectinload(Lead.call_logs).joinedload(CallLog.officer),
            selectinload(Lead.call_logs).selectinload(CallLog.unstructured_analyses)
        )
        .where(Lead.id == lead_id)
    )
    result = await db.execute(query)
    return result.scalar_one_or_none()

async def get_lead(db: AsyncSession, lead_id: int):
    result = await db.execute(select(Lead).where(Lead.id == lead_id))
    return result.scalar_one_or_none()

async def create_lead(db: AsyncSession, lead_data: LeadCreate):
    new_lead = Lead(**lead_data.dict())
    db.add(new_lead)
    await db.commit()
    await db.refresh(new_lead)
    return new_lead

async def update_lead(db: AsyncSession, lead_id: int, lead_data: LeadUpdate):
    lead = await get_lead(db, lead_id)
    if not lead:
        return None
    for field, value in lead_data.dict(exclude_unset=True).items():
        setattr(lead, field, value)
    await db.commit()
    await db.refresh(lead)
    return lead

async def delete_lead(db: AsyncSession, lead_id: int):
    lead = await get_lead(db, lead_id)
    if not lead:
        return None
    await db.delete(lead)
    await db.commit()
    return lead
