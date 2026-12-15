"""Run from backend/: python -m unittest test_lead_scoring"""
import contextlib
import io
import os
import unittest
from datetime import datetime

# Replaces any real address before the app loads .env; nothing connects to it.
os.environ["SUPABASE_DB_URL"] = "postgresql+asyncpg://test@localhost/unused"

from sqlalchemy import create_engine
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session

import app.models  # noqa: F401  (registers every table)
from app.core.database import Base
from app.models import CallLog, Lead, LeadScore, Officer, UnstructuredAnalysis
from app.routers.analysis import calculate_score
from app.routers.dashboard_router import get_call_list, get_dashboard_data
from app.routers.lead_router import analyze_lead, get_lead_details, get_lead_score_history, get_leads
from app.schemas.lead import LeadListItem
from app.services.lead_scorer import compute_score, priority_for


class FakeAsyncSession:
    """Async calls over an in-memory SQLite session, so no extra driver is needed."""

    def __init__(self, session):
        self.session = session
        self.statements = []

    def add(self, item):
        self.session.add(item)

    async def execute(self, statement):
        self.statements.append(statement)
        return self.session.execute(statement)

    async def scalar(self, statement):
        return self.session.scalar(statement)

    async def get(self, *args, **kwargs):
        return self.session.get(*args, **kwargs)

    async def commit(self):
        self.session.commit()


class LeadScoringTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        session = Session(engine, expire_on_commit=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(session.close)
        self.db = FakeAsyncSession(session)
        # The scorer prints emoji, which some Windows consoles cannot show.
        output = contextlib.redirect_stdout(io.StringIO())
        output.__enter__()
        self.addCleanup(output.__exit__, None, None, None)

    def add_lead(self, lead_id, intent="moderate"):
        self.db.add(Lead(id=lead_id, name=f"Lead {lead_id}", email=f"{lead_id}@example.com"))
        self.add_call(lead_id * 10, lead_id, day=1, intent=intent)
        self.db.session.commit()

    def add_call(self, call_id, lead_id, day, intent="moderate", conversion=50):
        self.db.add(CallLog(id=call_id, lead_id=lead_id, call_date=datetime(2026, 1, day)))
        self.db.add(UnstructuredAnalysis(
            call_id=call_id, intent_strength=intent, conversion_probability=conversion, trust_score=day
        ))
        self.db.session.commit()

    async def test_intent_strength_changes_the_score(self):
        scores = []
        for lead_id, intent in enumerate(["weak", "moderate", "Strong"], 1):
            self.add_lead(lead_id, intent)
            scores.append((await calculate_score(lead_id, self.db))["data"]["score"])
        self.assertEqual([round(score - scores[0], 2) for score in scores], [0, 5.6, 12])  # 7 and 15 points of the 125 possible

    def test_only_a_perfect_lead_scores_100(self):
        lead = Lead(credit_score=850, interest_level=10, status="Active")
        call = CallLog(duration_minutes=20)
        analysis = UnstructuredAnalysis(
            sentiment="positive", clarity_score=10, empathy_score=10, cooperation_index=1,
            conversion_probability=100, intent_strength="strong",
        )
        self.assertEqual(compute_score(lead, call, analysis)[0], 100)
        analysis.conversion_probability = 99
        self.assertLess(compute_score(lead, call, analysis)[0], 100)

    async def test_a_newer_unanalyzed_call_does_not_block_scoring(self):
        self.add_lead(1)
        self.db.add(CallLog(id=11, lead_id=1, call_date=datetime(2026, 1, 2)))
        self.db.session.commit()
        self.assertGreater((await calculate_score(1, self.db))["data"]["score"], 0)

    async def test_dashboard_sorts_calls_into_segments(self):
        self.add_lead(1)
        for call_id, (conversion, trust) in enumerate([(80, 8), (80, 3), (20, 8), (20, 3)], 11):
            self.db.add(CallLog(id=call_id, lead_id=1))
            self.db.add(UnstructuredAnalysis(
                call_id=call_id, conversion_probability=conversion, trust_score=trust
            ))
        self.db.session.commit()
        analytics = (await get_dashboard_data(self.db)).analytics
        counts = {s.segment: s.count for s in analytics.risk_opportunity_matrix}
        # add_lead's own call (conversion 50, trust 1) is the second low one
        self.assertEqual(counts, {
            "hot_prospects": 1, "risky_opportunities": 1, "nurture_candidates": 1, "deprioritize": 2,
        })

    async def test_each_scoring_adds_one_version_and_keeps_the_old_ones(self):
        self.add_lead(1)
        first = await analyze_lead(1, self.db)
        self.add_call(11, 1, day=2, intent="strong", conversion=90)
        self.db.add(CallLog(id=12, lead_id=1, call_date=datetime(2025, 1, 1)))  # never analyzed
        self.db.session.commit()
        self.db.session.expire_all()
        second = await analyze_lead(1, self.db)

        history = (await get_lead_score_history(1, self.db))["score_history"]
        self.assertEqual(
            [(h["version"], h["score"], h["call_ids_snapshot"]) for h in history],
            [(2, second["score_value"], [10, 11]), (1, first["score_value"], [10])],
        )
        self.assertGreater(second["score_value"], first["score_value"])
        self.assertEqual(second["score_version"], 2)

    async def test_call_list_shows_open_leads_once_with_current_values(self):
        for lead_id in range(1, 14):
            self.add_lead(lead_id)
            self.add_call(lead_id * 10 + 1, lead_id, day=2)
            for version, score in [(1, 99), (2, lead_id + 60)]:
                self.db.add(LeadScore(lead_id=lead_id, version=version, score=score))
        self.db.session.get(Lead, 13).status = "Closed"  # best score, but finished
        self.db.session.get(UnstructuredAnalysis, 24).next_actions = "Send the form"  # latest call of lead 12
        self.db.session.commit()

        result = await get_call_list(self.db)
        self.assertEqual(
            [(lead.id, lead.lead_score, lead.priority) for lead in result.priority_leads],
            [(n, n + 60, "hot" if n >= 10 else "warm") for n in range(12, 2, -1)],
        )
        self.assertEqual(result.priority_leads[0].next_actions, "Send the form")
        self.assertEqual((result.summary.total_leads, result.summary.hot_leads, result.summary.leads_waiting), (13, 4, 0))
        for statement in self.db.statements:
            statement.compile(dialect=postgresql.dialect())

    async def test_lead_list_has_score_officer_and_waiting_calls(self):
        self.db.add(Officer(id=1, name="First"))
        self.db.add(Officer(id=2, name="Latest"))
        self.add_lead(1)
        self.db.add(CallLog(id=11, lead_id=1, officer_id=2, call_date=datetime(2026, 1, 3), transcription="Agent: hi"))
        self.db.add(CallLog(id=12, lead_id=1, officer_id=1, call_date=datetime(2026, 1, 2)))  # nothing to analyze
        self.db.add(Lead(id=2, name="No calls"))
        self.db.add(LeadScore(lead_id=1, version=1, score=39.99))
        self.db.session.commit()
        items = [LeadListItem.model_validate(row, from_attributes=True) for row in await get_leads(self.db)]
        self.assertEqual(
            [(i.id, i.lead_score, i.priority, i.officer_name, i.calls_waiting) for i in items],
            [(1, 39.99, "cold", "Latest", 1), (2, None, None, None, 0)],
        )

    async def test_breakdown_is_shown_only_while_it_explains_the_saved_score(self):
        self.add_lead(1)
        await calculate_score(1, self.db)
        detail = await get_lead_details(1, self.db)
        points = sum(factor.points for factor in detail.score_breakdown)
        self.assertAlmostEqual(points / 125 * 100, detail.lead_score, places=1)
        self.assertEqual(detail.priority, priority_for(detail.lead_score))

        self.db.session.get(Lead, 1).credit_score = 800
        self.db.session.commit()
        self.assertEqual((await get_lead_details(1, self.db)).score_breakdown, [])


if __name__ == "__main__":
    unittest.main()
