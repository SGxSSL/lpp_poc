import { request } from "./api";

export function getAllLeads() {
  return request("/leads/", "load your leads");
}

export async function getLeadDetails(id) {
  const lead = await request(`/leads/${id}/details`, "load this lead");
  // The API returns calls in no fixed order; trends and "latest" need oldest first.
  lead.call_logs.sort((a, b) => new Date(a.call_date) - new Date(b.call_date));
  // If a call was analyzed twice, the newest analysis counts, as it does for the score.
  for (const call of lead.call_logs) {
    call.analysis = call.unstructured_analyses.reduce((a, b) => (a && a.id > b.id ? a : b), null);
  }
  return lead;
}

export function getCallList() {
  return request("/dashboard/call-list", "load the call list");
}

export function getReports() {
  return request("/dashboard/", "load the reports");
}

export function analyzeLead(id) {
  return request(`/leads/${id}/analyze`, "confirm the analysis finished", {
    method: "POST",
    signal: undefined, // AI analysis can outlast the normal timeout
  });
}

export function getLeadScoreHistory(id) {
  return request(`/leads/${id}/score-history`, "load the score history");
}
