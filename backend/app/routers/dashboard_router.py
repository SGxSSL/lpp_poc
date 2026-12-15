from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func, desc
from app.core.database import get_db
from app.schemas.dashboard import (
    DashboardResponse, DashboardMetrics, DashboardAnalytics,
    StatusDistribution, TypeDistribution, InterestDistribution,
    CreditScoreDistribution, SentimentDistribution, PriorityLead, RecentActivity,
    DecisionStageDistribution, IntentStrengthDistribution, EmotionDistribution,
    FollowUpPriorityDistribution, ConversionTrend, TrustTrend, RiskOpportunitySegment,
    TopKeyword, TopPainPoint, NextActionDistribution
)
from app.models.lead import Lead
from app.models.call_log import CallLog
from app.models.unstructured_analysis import UnstructuredAnalysis
from app.models.lead_score import LeadScore
from collections import Counter, defaultdict
from datetime import datetime, timedelta
import logging
import json

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def average(values):
    """Average of the measured values, or None if nothing was measured."""
    measured = [value for value in values if value is not None]
    return round(sum(measured) / len(measured), 2) if measured else None


def count_values(values):
    return Counter(value for value in values if value is not None).items()


def daily_averages(analyses, field, since):
    """(date, average, count) for each day with measured values, oldest first."""
    days = defaultdict(list)
    for analysis in analyses:
        value = getattr(analysis, field)
        if value is not None and analysis.created_at and analysis.created_at >= since:
            days[str(analysis.created_at.date())].append(value)
    return [(day, average(values), len(values)) for day, values in sorted(days.items())]


@router.get("/", response_model=DashboardResponse)
async def get_dashboard_data(db: AsyncSession = Depends(get_db)):
    """
    Comprehensive dashboard endpoint that returns all analytics and metrics.
    """
    logger.info("📊 Fetching dashboard data")
    
    # Each request to the database takes a noticeable time, so the rows are read once and counted here
    # shortcut: reads every analysis on each load, move the counting into SQL at around 50,000 calls
    leads = (await db.execute(
        select(Lead.status, Lead.lead_type, Lead.interest_level, Lead.credit_score)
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
            UnstructuredAnalysis.keywords,
            UnstructuredAnalysis.pain_points,
            UnstructuredAnalysis.next_actions,
        )
    )).all()
    total_calls = await db.scalar(select(func.count(CallLog.id))) or 0

    # === METRICS ===
    total_leads = len(leads)
    analyzed_calls = len({a.call_id for a in analyses if a.call_id is not None})

    metrics = DashboardMetrics(
        total_leads=total_leads,
        active_leads=sum(lead.status == "Active" for lead in leads),
        hot_leads=sum((lead.interest_level or 0) >= 8 for lead in leads),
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
        for sentiment, count in count_values(a.sentiment for a in analyses)
    ]
    decision_stage_distribution = [
        DecisionStageDistribution(
            stage=stage,
            count=count,
            avg_conversion_prob=average(a.conversion_probability for a in analyses if a.decision_stage == stage)
        )
        for stage, count in count_values(a.decision_stage for a in analyses)
    ]
    intent_strength_distribution = [
        IntentStrengthDistribution(strength=strength, count=count)
        for strength, count in count_values(a.intent_strength for a in analyses)
    ]
    emotion_distribution = [
        EmotionDistribution(emotion=emotion, count=count)
        for emotion, count in count_values(a.dominant_emotion.capitalize() for a in analyses if a.dominant_emotion)
    ]
    followup_priority_distribution = [
        FollowUpPriorityDistribution(priority=priority, count=count)
        for priority, count in count_values(a.followup_priority for a in analyses)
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
    
    # Top keywords (extract from JSON keywords field)
    keyword_freq = {}
    for a in analyses:
        keywords_data = a.keywords
        if keywords_data:
            if isinstance(keywords_data, str):
                try:
                    keywords_data = json.loads(keywords_data)
                except:
                    continue
            
            if isinstance(keywords_data, list):
                for kw in keywords_data:
                    if isinstance(kw, str):
                        keyword_freq[kw] = keyword_freq.get(kw, 0) + 1
                    elif isinstance(kw, dict) and 'keyword' in kw:
                        keyword_freq[kw['keyword']] = keyword_freq.get(kw['keyword'], 0) + 1
    
    top_keywords = [
        TopKeyword(keyword=k, frequency=v)
        for k, v in sorted(keyword_freq.items(), key=lambda x: x[1], reverse=True)[:10]
    ]
    
    # Top pain points
    pain_point_freq = {}
    for a in analyses:
        pain_text = a.pain_points
        if pain_text:
            # Simple word extraction
            words = pain_text.lower().split()
            for word in words:
                if len(word) > 4:  # Only meaningful words
                    pain_point_freq[word] = pain_point_freq.get(word, 0) + 1
    
    top_pain_points = [
        TopPainPoint(pain_point=k, frequency=v)
        for k, v in sorted(pain_point_freq.items(), key=lambda x: x[1], reverse=True)[:10]
    ]
    
    # Next actions distribution
    action_freq = {}
    for a in analyses:
        action_text = a.next_actions
        if action_text:
            # Extract first sentence/action
            first_action = action_text.split('.')[0].strip()
            if first_action:
                action_freq[first_action] = action_freq.get(first_action, 0) + 1
    
    next_actions = [
        NextActionDistribution(action=k, count=v)
        for k, v in sorted(action_freq.items(), key=lambda x: x[1], reverse=True)[:10]
    ]
    
    analytics = DashboardAnalytics(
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
        top_keywords=top_keywords,
        top_pain_points=top_pain_points,
        next_actions=next_actions
    )
    
    # === PRIORITY LEADS ===
    # One row per lead: its current score and its latest analyzed call
    ranked_scores = select(
        LeadScore.lead_id,
        LeadScore.score,
        func.row_number().over(
            partition_by=LeadScore.lead_id,
            order_by=(LeadScore.version.desc(), LeadScore.id.desc())
        ).label("position")
    ).subquery()
    ranked_analyses = (
        select(
            CallLog.lead_id,
            UnstructuredAnalysis.conversion_probability,
            UnstructuredAnalysis.trust_score,
            func.row_number().over(
                partition_by=CallLog.lead_id,
                order_by=(CallLog.call_date.desc(), UnstructuredAnalysis.id.desc())
            ).label("position")
        )
        .join(UnstructuredAnalysis, UnstructuredAnalysis.call_id == CallLog.id)
        .subquery()
    )
    priority_result = await db.execute(
        select(
            Lead,
            ranked_scores.c.score,
            ranked_analyses.c.conversion_probability,
            ranked_analyses.c.trust_score
        )
        .join(ranked_scores, (ranked_scores.c.lead_id == Lead.id) & (ranked_scores.c.position == 1))
        .outerjoin(ranked_analyses, (ranked_analyses.c.lead_id == Lead.id) & (ranked_analyses.c.position == 1))
        .order_by(desc(ranked_scores.c.score), Lead.id)
        .limit(10)
    )

    priority_leads = [
        PriorityLead(
            id=lead.id,
            name=lead.name,
            email=lead.email,
            lead_type=lead.lead_type,
            status=lead.status,
            interest_level=lead.interest_level,
            credit_score=lead.credit_score,
            lead_score=lead_score,
            source=lead.source,
            last_contact_date=lead.last_contact_date,
            created_at=lead.created_at,
            conversion_probability=conversion_prob,
            trust_score=trust_score
        )
        for lead, lead_score, conversion_prob, trust_score in priority_result.all()
    ]

    # === RECENT ACTIVITY ===
    # Get recently created leads
    recent_leads_result = await db.execute(
        select(Lead)
        .order_by(desc(Lead.created_at))
        .limit(10)
    )
    recent_leads = recent_leads_result.scalars().all()
    
    recent_activity = [
        RecentActivity(
            id=lead.id,
            name=lead.name,
            email=lead.email,
            lead_type=lead.lead_type,
            status=lead.status,
            created_at=lead.created_at,
            activity_type="new_lead",
            description=f"New {lead.lead_type or 'lead'} added"
        )
        for lead in recent_leads
    ]
    
    logger.info(f"✅ Dashboard data compiled: {total_leads} leads, {analyzed_calls} analyzed calls")
    
    return DashboardResponse(
        metrics=metrics,
        analytics=analytics,
        priority_leads=priority_leads,
        recent_activity=recent_activity
    )
