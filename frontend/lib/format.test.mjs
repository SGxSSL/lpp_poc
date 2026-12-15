// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { contactAge, daysSince, describeReason, formatDate, telHref, transcriptTurns } from "./format.js";
import { filterLeads } from "./leads.js";

test("dates keep their calendar day, and ages count calendar days", () => {
  assert.equal(formatDate("2026-12-06"), "6 Dec 2026");
  const morning = new Date(2026, 11, 15, 8);
  assert.equal(daysSince("2026-12-14T22:00:00", morning), 1);
  assert.equal(contactAge("2026-12-15", morning), "Today");
  assert.equal(contactAge(null, morning), "Never contacted");
});

test("saved score notes become plain words", () => {
  assert.equal(
    describeReason("Calculated from intent=moderate, sentiment=neutral, clarity=6.4, credit=719, cooperation=0.54"),
    "Moderate intent, neutral mood, clarity 6.4/10, cooperation 5.4/10, credit score 719"
  );
  assert.equal(describeReason("Calculated from intent=None, sentiment=positive, clarity=None, credit=None, cooperation=None"), "Positive mood");
  assert.equal(describeReason("Adjusted by hand"), "Adjusted by hand");
});

test("transcripts split into speaker turns", () => {
  assert.deepEqual(transcriptTurns("Agent: Hello.\nStill me.\n\nCustomer: Rate: 5%"), [
    { speaker: "Agent", text: "Hello. Still me." },
    { speaker: "Customer", text: "Rate: 5%" },
  ]);
});

test("phone links keep only what a dialer needs", () => {
  assert.equal(telHref("+1 (203) 555-0130"), "tel:+12035550130");
});

test("lead filters combine, and missing scores sort last both ways", () => {
  const leads = [
    { name: "A", lead_score: 40, priority: "warm", status: "Active", last_contact_date: "2026-12-01", calls_waiting: 0 },
    { name: "B", lead_score: null, priority: null, status: "Active", last_contact_date: null, calls_waiting: 2 },
    { name: "C", lead_score: 90, priority: "hot", status: "Pending", last_contact_date: "2026-12-14", calls_waiting: 0 },
  ];
  const since = (d) => daysSince(d, new Date(2026, 11, 15));
  const names = (f) =>
    filterLeads(leads, { search: "", sort: "lead_score", dir: "desc", ...f }, since).map((l) => l.name).join("");
  assert.equal(names({}), "CAB");
  assert.equal(names({ dir: "asc" }), "ACB");
  assert.equal(names({ contact: "week" }), "AB");
  assert.equal(names({ priority: "none", status: "Active" }), "B");
  assert.equal(names({ waiting: "1" }), "B");
  assert.equal(names({ search: " c " }), "C");
});
