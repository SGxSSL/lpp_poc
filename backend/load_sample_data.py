"""
Fill an empty database with sample data. Stops if any lead or officer exists.

Calls: talkmap/banking-conversation-corpus on Hugging Face (MIT license,
synthetic conversations). Officers and lead details are made up.

Usage:
    python load_sample_data.py
"""
import asyncio
import json
import random
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta

from sqlalchemy import func
from sqlalchemy.future import select

from app.core.database import AsyncSessionLocal, engine
from app.models import CallLog, Lead, Officer

API = "https://datasets-server.huggingface.co"
DATASET = {"dataset": "talkmap/banking-conversation-corpus", "config": "default", "split": "train"}
SOURCE = "Sample data"
LOANS = {
    "Home Loan": ("apply home loan mortgage", r"home loan|mortgage"),
    "Personal Loan": ("apply personal loan", r"personal loan"),
    "Auto Loan": ("apply car loan auto loan", r"car loan|auto loan"),
}
CALLS_PER_LEAD = [3, 1, 2, 1, 2, 1, 3, 1, 2, 0]  # used once per loan type
OFFICERS = [
    ("Nadia Rahman", "North", "Home Loan", 9),
    ("Owen Clarke", "South", "Personal Loan", 4),
    ("Ines Moreau", "East", "Auto Loan", 6),
    ("Vikram Shah", "West", "Home Loan", 2),
]
LEAD_NAMES = """Amara Obi|Ben Holloway|Carla Mendes|Dev Malhotra|Elena Petrova|Farid Aziz|Grace Lindqvist|Hugo Tanaka
Isha Kulkarni|Jonas Weber|Kavya Reddy|Liam Doherty|Mina Park|Noah Abebe|Olivia Grant|Pablo Serrano|Quinn Murphy
Rosa Delgado|Samir Haddad|Tara Whitfield|Umar Siddiqui|Vera Novak|Wesley Chan|Ximena Rojas|Yusuf Demir|Zoe Barrett
Arjun Nair|Bianca Rossi|Caleb Osei|Divya Menon""".replace("\n", "|").split("|")


def fetch(path, **params):
    url = f"{API}/{path}?{urllib.parse.urlencode({**DATASET, **params})}"
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                return json.load(response)["rows"]
        except OSError:
            if attempt == 4:
                raise
            time.sleep(5 * 2**attempt)  # the public viewer limits how fast we can ask


def find_calls(query, pattern, wanted, used):
    """Full conversations in which the customer raises this kind of loan early on."""
    calls = []
    matches = (m for page in range(4) for m in fetch("search", query=query, offset=page * 100, length=100))
    for match in matches:
        conversation_id = match["row"]["conversation_id"]
        if conversation_id in used or match["row"]["speaker"] != "client":
            continue
        used.add(conversation_id)
        nearby = fetch("rows", offset=max(0, match["row_idx"] - 50), length=100)
        # The first and last conversation fetched may be cut off
        if conversation_id in (nearby[0]["row"]["conversation_id"], nearby[-1]["row"]["conversation_id"]):
            continue
        turns = [r["row"] for r in nearby if r["row"]["conversation_id"] == conversation_id and r["row"]["text"]]
        opening = " ".join([t["text"] for t in turns if t["speaker"] == "client"][:3])
        if len(turns) >= 12 and re.search(pattern, opening, re.I):
            calls.append(turns)
        if len(calls) == wanted:
            return calls
    raise RuntimeError(f"Found only {len(calls)} of {wanted} calls for: {query}")


def transcript(turns, lead_name, officer_name):
    """Dataset turns as the "Agent: ..." lines the analyzer reads, using our names."""
    lines = [(t["speaker"], t["text"].strip()) for t in turns]
    said = {who: " ".join(text for w, text in lines if w == who) for who in ("agent", "client")}
    introduced = r"\b(?:[Mm]y name is|[Tt]his is|I'm) ([A-Z][a-z]+)"
    addressed = r", ([A-Z][a-z]+)[.,!?]"  # "Thank you, Della."
    agent_names = set(re.findall(introduced, said["agent"]) + re.findall(addressed, said["client"]))
    customer_names = set(re.findall(introduced, said["client"]) + re.findall(addressed, said["agent"]))
    new_names = dict.fromkeys(customer_names, lead_name.split()[0]) | dict.fromkeys(agent_names, officer_name.split()[0])
    if new_names:
        old = re.compile(rf"\b({'|'.join(new_names)})\b")
        lines = [(who, old.sub(lambda m: new_names[m[1]], text)) for who, text in lines]
    text = "\n".join(f"{'Agent' if who == 'agent' else 'Customer'}: {line}" for who, line in lines if line)
    text = re.sub(r"(Mr\./Ms\.|Mr\.|Ms\.|Mrs\.) [A-Z]\w+", lambda m: f"{m[1]} {lead_name.split()[-1]}", text)
    # Invented account and ID numbers still look sensitive, so mask them
    return re.sub(r"(?<![\d$,])\d(?:[ -]?\d){6,}", "[number removed]", text)


def build_records():
    rng = random.Random(7)  # the same sample every time
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    officers = [Officer(name=n, region=r, specialty=s, experience_years=y) for n, r, s, y in OFFICERS]
    names, used, leads = iter(LEAD_NAMES), set(), []
    for loan_type, (query, pattern) in LOANS.items():
        calls = iter(find_calls(query, pattern, sum(CALLS_PER_LEAD), used))
        for call_count in CALLS_PER_LEAD:
            name = next(names)
            lead = Lead(
                name=name,
                email=f"{name.lower().replace(' ', '.')}@example.com",
                phone=f"555-01{len(leads):02d}",
                credit_score=rng.choice([None, *range(560, 821, 10)]),
                interest_level=rng.randint(2, 10),
                source=SOURCE,
                status=rng.choice(["Active", "Active", "Qualified", "Pending"]),
                lead_type=loan_type,
            )
            officer = rng.choice(officers)
            for days_ago in sorted(rng.sample(range(1, 45), call_count), reverse=True):
                turns = next(calls)
                start, end = (datetime.fromisoformat(turns[i]["date_time"]) for i in (0, -1))
                call_date = today - timedelta(days=days_ago, hours=-rng.randint(9, 17))
                lead.last_contact_date = call_date.date()
                lead.call_logs.append(CallLog(
                    officer=officer,
                    call_date=call_date,
                    duration_minutes=max(1, round((end - start).total_seconds() / 60)),
                    channel="Phone",
                    transcription=transcript(turns, name, officer.name),
                ))
            leads.append(lead)
    return officers, leads


async def load():
    engine.echo = False
    async with AsyncSessionLocal() as db:
        if await db.scalar(select(func.count(Lead.id))) or await db.scalar(select(func.count(Officer.id))):
            print("The database already has leads or officers, so nothing was added.")
        else:
            officers, leads = build_records()
            call_count = sum(len(lead.call_logs) for lead in leads)
            db.add_all([*officers, *leads])
            await db.commit()
            print(f"Added {len(officers)} officers, {len(leads)} leads and {call_count} calls.")
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(load())
