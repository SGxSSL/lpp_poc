// The same limits as HOT_SCORE and WARM_SCORE in backend/app/services/lead_scorer.py.
export const HOT_SCORE = 70;
export const WARM_SCORE = 40;

export const PRIORITY_LABELS = { hot: "Hot", warm: "Warm", cold: "Cold", none: "Not scored" };

const CONTACT_LIMIT = { week: 7, month: 30 };

const matches = (lead, filters, daysSince) => {
  const query = filters.search.trim().toLowerCase();
  const days = daysSince(lead.last_contact_date);
  return (
    (!query || [lead.name, lead.email, lead.phone].some((v) => v?.toLowerCase().includes(query))) &&
    (!filters.priority || (lead.priority ?? "none") === filters.priority) &&
    (!filters.status || lead.status === filters.status) &&
    (!filters.type || lead.lead_type === filters.type) &&
    (!filters.officer || lead.officer_name === filters.officer) &&
    (!filters.waiting || lead.calls_waiting > 0) &&
    (!filters.contact || days === null || days > CONTACT_LIMIT[filters.contact])
  );
};

// Missing values always go last, whichever way the list is sorted.
export function compareBy(key, direction) {
  const sign = direction === "asc" ? 1 : -1;
  return (a, b) => {
    const [x, y] = [a[key], b[key]];
    if (x == null || y == null) return (x == null) - (y == null);
    return sign * (typeof x === "string" ? x.localeCompare(y) : x - y);
  };
}

export const filterLeads = (leads, filters, daysSince) =>
  leads.filter((lead) => matches(lead, filters, daysSince)).sort(compareBy(filters.sort, filters.dir));
