from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func, or_
from app.core.database import get_db
from app.schemas.dashboard import (
    DashboardResponse, DashboardMetrics, DashboardAnalytics,
    CallListResponse, CallListSummary, PriorityDistribution,
    StatusDistribution, TypeDistribution, InterestDistribution,
    CreditScoreDistribution, SentimentDistribution, PriorityLead,
    DecisionStageDistribution, IntentStrengthDistribution, EmotionDistribution,
    FollowUpPriorityDistribution, ConversionTrend, TrustTrend, RiskOpportunitySegment,
    TopPainPoint,
)
from app.models.lead import Lead
from app.models.call_log import CallLog
from app.models.unstructured_analysis import UnstructuredAnalysis
from app.crud.lead_crud import lead_rows
from app.services.lead_scorer import HOT_SCORE, priority_for
from collections import Counter, defaultdict
from datetime import datetime, timedelta
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


# Nobody should call a finished lead. The status is free text, so the usual words are listed here
CLOSED_STATUSES = ("closed", "won", "lost", "converted", "rejected", "disbursed")


def average(values):
    """Average of the measured values, or None if nothing was measured."""
    measured = [value for value in values if value is not None]
    return round(sum(measured) / len(measured), 2) if measured else None


def count_values(values, order=()):
    """(value, count) pairs: in the given order if there is one, then the most common first."""
    counts = Counter(value for value in values if value is not None)
    rank = {value: position for position, value in enumerate(order)}
    return sorted(counts.items(), key=lambda item: (rank.get(item[0].lower(), len(rank)), -item[1]))


def daily_averages(analyses, field, since):
    """(date, average, count) for each day with measured values, oldest first."""
    days = defaultdict(list)
    for analysis in analyses:
        value = getattr(analysis, field)
        if value is not None and analysis.created_at and analysis.created_at >= since:
            days[str(analysis.created_at.date())].append(value)
    return [(day, average(values), len(values)) for day, values in sorted(days.items())]


@router.get("/call-list", response_model=CallListResponse)
async def get_call_list(db: AsyncSession = Depends(get_db)):
    """The open leads to call first, each with the advice from its latest analyzed call."""
    rows = lead_rows().subquery()
    total, active, hot, waiting = (await db.execute(
        select(
            func.count(),
            func.count().filter(rows.c.status == "Active"),
            func.count().filter(rows.c.lead_score >= HOT_SCORE),
            func.count().filter(rows.c.calls_waiting > 0),
        ).select_from(rows)
    )).one()

    advice = (
        select(
            CallLog.lead_id,
            UnstructuredAnalysis.next_actions,
            UnstructuredAnalysis.objections,
            UnstructuredAnalysis.pain_points,
            func.row_number().over(
                partition_by=CallLog.lead_id,
                order_by=(CallLog.call_date.desc(), UnstructuredAnalysis.id.desc())
            ).label("position")
        )
        .join(UnstructuredAnalysis, UnstructuredAnalysis.call_id == CallLog.id)
        .subquery()
    )
    priority_leads = (await db.execute(
        select(rows, advice.c.next_actions, advice.c.objections, advice.c.pain_points)
        .outerjoin(advice, (advice.c.lead_id == rows.c.id) & (advice.c.position == 1))
        .where(
            rows.c.lead_score.is_not(None),
            or_(rows.c.status.is_(None), func.lower(rows.c.status).not_in(CLOSED_STATUSES)),
        )
        .order_by(rows.c.lead_score.desc(), rows.c.id)
        .limit(10)
    )).all()

    return CallListResponse(
        summary=CallListSummary(total_leads=total, active_leads=active, hot_leads=hot, leads_waiting=waiting),
        priority_leads=[PriorityLead.model_validate(lead, from_attributes=True) for lead in priority_leads],
    )


@router.get("/", response_model=DashboardResponse)
async def get_dashboard_data(db: AsyncSession = Depends(get_db)):
    """Counts, averages and trends for the Reports page."""
    logger.info("📊 Fetching dashboard data")
    
    # Each request to the database takes a noticeable time, so the rows are read once and counted here
    # shortcut: reads every analysis on each load, move the counting into SQL at around 50,000 calls
    rows = lead_rows().subquery()
    leads = (await db.execute(
        select(rows.c.status, rows.c.lead_type, rows.c.interest_level, rows.c.credit_score, rows.c.lead_score)
    )).all()
    analyses = (await db.execute(
        select(
            UnstructuredAnalysis.call_id,
            UnstructuredAnalysis.created_at,
            UnstructuredAnalysis.sentiment,
            UnstructuredAnalysis.decision_stage,
            UnstructuredAnalysis.intent_strength,
            UnstructuredAnalysis.dominant_emotion,
            UnstructuredAnalysis.followup_priority,
            UnstructuredAnalysis.conversion_probability,
            UnstructuredAnalysis.trust_score,
            UnstructuredAnalysis.clarity_score,
            UnstructuredAnalysis.empathy_score,
            UnstructuredAnalysis.cooperation_index,
            UnstructuredAnalysis.interruptions,
            UnstructuredAnalysis.pain_points,
        )
    )).all()
    total_calls = await db.scalar(select(func.count(CallLog.id))) or 0

    # === METRICS ===
    total_leads = len(leads)
    analyzed_calls = len({a.call_id for a in analyses if a.call_id is not None})

    metrics = DashboardMetrics(
        total_leads=total_leads,
        active_leads=sum(lead.status == "Active" for lead in leads),
        avg_credit_score=average(lead.credit_score for lead in leads) or 0.0,
        total_calls=total_calls,
        analyzed_calls=analyzed_calls,
        avg_conversion_probability=average(a.conversion_probability for a in analyses),
        avg_trust_score=average(a.trust_score for a in analyses),
        avg_clarity_score=average(a.clarity_score for a in analyses),
        avg_empathy_score=average(a.empathy_score for a in analyses),
        avg_cooperation_index=average(a.cooperation_index for a in analyses),
        avg_interruptions=average(a.interruptions for a in analyses)
    )

    # === ANALYTICS ===
    priorities = Counter(priority_for(lead.lead_score) for lead in leads)
    priority_distribution = [
        PriorityDistribution(priority=priority, count=priorities[priority])
        for priority in ("hot", "warm", "cold", None) if priorities[priority]
    ]
    status_distribution = [
        StatusDistribution(status=status, count=count)
        for status, count in count_values(lead.status or "Unknown" for lead in leads)
    ]
    type_distribution = [
        TypeDistribution(lead_type=lead_type, count=count)
        for lead_type, count in count_values(lead.lead_type or "Unknown" for lead in leads)
    ]

    # Interest level distribution
    all_interest_levels = [lead.interest_level for lead in leads if lead.interest_level is not None]

    interest_buckets = {"High (8-10)": 0, "Medium (5-7)": 0, "Low (0-4)": 0}
    for level in all_interest_levels:
        if level >= 8:
            interest_buckets["High (8-10)"] += 1
        elif level >= 5:
            interest_buckets["Medium (5-7)"] += 1
        else:
            interest_buckets["Low (0-4)"] += 1
    
    interest_distribution = [
        InterestDistribution(level=k, count=v) 
        for k, v in interest_buckets.items() if v > 0
    ]
    
    # Credit score distribution
    all_credits = [lead.credit_score for lead in leads if lead.credit_score is not None]

    credit_buckets = {
        "Excellent (750+)": 0,
        "Good (700-749)": 0,
        "Fair (650-699)": 0,
        "Poor (<650)": 0
    }
    for score in all_credits:
        if score >= 750:
            credit_buckets["Excellent (750+)"] += 1
        elif score >= 700:
            credit_buckets["Good (700-749)"] += 1
        elif score >= 650:
            credit_buckets["Fair (650-699)"] += 1
        else:
            credit_buckets["Poor (<650)"] += 1
    
    credit_distribution = [
        CreditScoreDistribution(bucket=k, count=v)
        for k, v in credit_buckets.items() if v > 0
    ]
    
    sentiment_distribution = [
        SentimentDistribution(sentiment=sentiment, count=count)
        for sentiment, count in count_values((a.sentiment for a in analyses), ("positive", "neutral", "negative"))
    ]
    decision_stage_distribution = [
        DecisionStageDistribution(
            stage=stage,
            count=count,
            avg_conversion_prob=average(a.conversion_probability for a in analyses if a.decision_stage == stage)
        )
        for stage, count in count_values((a.decision_stage for a in analyses), ("awareness", "consideration", "decision", "action"))
    ]
    intent_strength_distribution = [
        IntentStrengthDistribution(strength=strength, count=count)
        for strength, count in count_values((a.intent_strength for a in analyses), ("strong", "moderate", "weak"))
    ]
    emotion_distribution = [
        EmotionDistribution(emotion=emotion, count=count)
        for emotion, count in count_values(a.dominant_emotion.capitalize() for a in analyses if a.dominant_emotion)
    ]
    followup_priority_distribution = [
        FollowUpPriorityDistribution(priority=priority, count=count)
        for priority, count in count_values((a.followup_priority for a in analyses), ("high", "medium", "low"))
    ]

    # Trends (last 30 days)
    thirty_days_ago = datetime.now() - timedelta(days=30)
    conversion_trends = [
        ConversionTrend(date=day, avg_conversion=value, count=count)
        for day, value, count in daily_averages(analyses, "conversion_probability", thirty_days_ago)
    ]
    trust_trends = [
        TrustTrend(date=day, avg_trust=value, count=count)
        for day, value, count in daily_averages(analyses, "trust_score", thirty_days_ago)
    ]

    # Risk & Opportunity Matrix: conversion runs from 0 to 100, trust from 0 to 10
    segments = {
        "hot_prospects": [],  # High conv, high trust
        "risky_opportunities": [],  # High conv, low trust
        "nurture_candidates": [],  # Low conv, high trust
        "deprioritize": []  # Low conv, low trust
    }
    
    for a in analyses:
        conv, trust = a.conversion_probability, a.trust_score
        if conv is None or trust is None:
            continue
        if conv >= 60:
            segment = "hot_prospects" if trust >= 6 else "risky_opportunities"
        else:
            segment = "nurture_candidates" if trust >= 6 else "deprioritize"
        segments[segment].append((conv, trust))

    risk_opportunity_matrix = []
    for segment, data in segments.items():
        if data:
            avg_conv = sum(d[0] for d in data) / len(data)
            avg_trust = sum(d[1] for d in data) / len(data)
            risk_opportunity_matrix.append(RiskOpportunitySegment(
                segment=segment,
                count=len(data),
                avg_conversion=round(avg_conv, 2),
                avg_trust=round(avg_trust, 2)
            ))
    
    # shortcut: only identical sentences are counted together, group by meaning once real calls word them differently
    top_pain_points = [
        TopPainPoint(pain_point=pain_point, frequency=count)
        for pain_point, count in count_values(a.pain_points.strip() for a in analyses if a.pain_points)[:10]
    ]

    analytics = DashboardAnalytics(
        priority_distribution=priority_distribution,
        status_distribution=status_distribution,
        type_distribution=type_distribution,
        interest_distribution=interest_distribution,
        credit_distribution=credit_distribution,
        sentiment_distribution=sentiment_distribution,
        decision_stage_distribution=decision_stage_distribution,
        intent_strength_distribution=intent_strength_distribution,
        emotion_distribution=emotion_distribution,
        followup_priority_distribution=followup_priority_distribution,
        conversion_trends=conversion_trends,
        trust_trends=trust_trends,
        risk_opportunity_matrix=risk_opportunity_matrix,
        top_pain_points=top_pain_points,
    )
    
    logger.info(f"✅ Dashboard data compiled: {total_leads} leads, {analyzed_calls} analyzed calls")
    
    return DashboardResponse(
        metrics=metrics,
        analytics=analytics
    )
