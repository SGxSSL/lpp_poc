"""
Rescore every lead that already has a score, using its saved call analyses.

Adds one new score version per lead on every run. Changes no older version and
does not call Gemini.

Usage:
    python rescore_leads.py
"""
import asyncio
import contextlib
import io

from sqlalchemy.future import select

import app.models  # noqa: F401  (registers every table)
from app.core.database import AsyncSessionLocal, engine
from app.models import LeadScore
from app.services.lead_scorer import calculate_lead_score


async def rescore_leads():
    engine.echo = False
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(LeadScore.lead_id).where(LeadScore.lead_id.isnot(None)).distinct().order_by(LeadScore.lead_id)
        )
        lead_ids = result.scalars().all()

    rescored = 0
    for lead_id in lead_ids:
        # A session per lead, so one failure cannot affect the next lead
        async with AsyncSessionLocal() as db:
            try:
                # The scorer prints customer names, so keep its output off the screen
                with contextlib.redirect_stdout(io.StringIO()):
                    result = await calculate_lead_score(lead_id, db)
            except Exception as e:
                result = {"error": type(e).__name__}
        if "error" in result:
            print(f"Lead {lead_id}: not rescored ({result['error']})")
        else:
            rescored += 1
            print(f"Lead {lead_id}: {result['score']} (v{result['version']})")

    print(f"Rescored {rescored} of {len(lead_ids)} leads.")
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(rescore_leads())
