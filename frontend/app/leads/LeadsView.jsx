"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageError, PageLoading } from "@/components/PageState";
import {
  Button,
  EmptyState,
  PageHeader,
  Score,
  SearchBox,
  Select,
  SortHeader,
  StatusBadge,
} from "@/components/ui";
import { contactAge, creditBand, daysSince, formatDate, plural, telHref } from "@/lib/format";
import { filterLeads, PRIORITY_LABELS } from "@/lib/leads";
import { useLoad } from "@/lib/useLoad";
import { useUrlState } from "@/lib/useUrlState";
import { getAllLeads } from "@/services/leadService";

const PAGE_SIZE = 50;
const DEFAULTS = {
  priority: "",
  status: "",
  type: "",
  officer: "",
  contact: "",
  waiting: "",
  sort: "lead_score",
  dir: "desc",
  page: "1",
};
const NO_FILTERS = { priority: "", status: "", type: "", officer: "", contact: "", waiting: "", page: "1" };

const COLUMNS = [
  { label: "Lead", column: "name" },
  { label: "Score", column: "lead_score", firstDirection: "desc" },
  { label: "Status", column: "status", className: "hidden sm:table-cell" },
  { label: "Interest", column: "interest_level", firstDirection: "desc", className: "hidden xl:table-cell" },
  { label: "Credit score", column: "credit_score", firstDirection: "desc", className: "hidden xl:table-cell" },
  { label: "Phone", column: "phone", className: "hidden md:table-cell" },
  { label: "Officer", column: "officer_name", className: "hidden 2xl:table-cell" },
  { label: "Last contact", column: "last_contact_date", className: "hidden md:table-cell" },
];

export default function LeadsView() {
  const { data: leads, loading, error, retry } = useLoad(getAllLeads);
  const [view, setView] = useUrlState(DEFAULTS);
  // A search is often a customer's name, so it stays in this tab and out of the address.
  const [search, setSearchValue] = useState(() =>
    typeof window === "undefined" ? "" : sessionStorage.getItem("leadSearch") ?? ""
  );
  const setSearch = (value) => {
    setSearchValue(value);
    sessionStorage.setItem("leadSearch", value);
    setView({ page: "1" });
  };

  // The lead page uses this to come back to the same list.
  const query = useSearchParams().toString();
  useEffect(() => sessionStorage.setItem("leadFilters", query && `?${query}`), [query]);

  const { priority, status, type, officer, contact, waiting, sort, dir } = view;
  const found = useMemo(
    () =>
      leads
        ? filterLeads(leads, { search, priority, status, type, officer, contact, waiting, sort, dir }, daysSince)
        : [],
    [leads, search, priority, status, type, officer, contact, waiting, sort, dir]
  );

  if (loading) return <PageLoading title="Leads" label="Loading leads..." />;
  if (error) return <PageError title="Leads" error={error} retry={retry} />;

  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(view.page) || 1), pages);
  const start = (page - 1) * PAGE_SIZE;
  const rows = found.slice(start, start + PAGE_SIZE);

  const filtered = search.trim() || Object.keys(NO_FILTERS).some((key) => key !== "page" && view[key]);
  const clear = () => {
    setSearchValue("");
    sessionStorage.removeItem("leadSearch");
    setView(NO_FILTERS);
  };
  const choices = (key, all) => [
    ["", all],
    ...[...new Set(leads.map((lead) => lead[key]).filter(Boolean))].sort().map((value) => [value, value]),
  ];
  const filter = (key) => ({ value: view[key], onChange: (value) => setView({ [key]: value, page: "1" }) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Leads">
          <span role="status">
            {filtered ? `${found.length.toLocaleString("en-US")} of ${plural(leads.length, "lead")}` : plural(leads.length, "lead")}
          </span>
        </PageHeader>
        <SearchBox label="Search name, email or phone" value={search} onChange={setSearch} />
      </div>

      <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-3 xl:grid-cols-[repeat(6,minmax(0,1fr))_auto]">
        <Select
          label="Priority"
          {...filter("priority")}
          options={[["", "All priorities"], ...Object.entries(PRIORITY_LABELS)]}
        />
        <Select label="Status" {...filter("status")} options={choices("status", "All statuses")} />
        <Select label="Loan type" {...filter("type")} options={choices("lead_type", "All loan types")} />
        <Select label="Officer" {...filter("officer")} options={choices("officer_name", "All officers")} />
        <Select
          label="Last contact"
          {...filter("contact")}
          options={[
            ["", "Any time"],
            ["week", "Over 7 days ago"],
            ["month", "Over 30 days ago"],
          ]}
        />
        <Select
          label="Call analysis"
          {...filter("waiting")}
          options={[
            ["", "All leads"],
            ["1", "Calls to analyze"],
          ]}
        />
        {filtered && (
          <Button look="secondary" onClick={clear}>
            Clear
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        {rows.length > 0 ? (
          <table className="w-full text-sm">
            <caption className="sr-only">Leads. Use the column buttons to sort.</caption>
            <thead className="border-b border-line bg-canvas text-muted">
              <tr>
                {COLUMNS.map((column) => (
                  <SortHeader
                    key={column.column}
                    {...column}
                    sort={sort}
                    dir={dir}
                    onSort={(nextSort, nextDir) => setView({ sort: nextSort, dir: nextDir, page: "1" })}
                  />
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((lead) => (
                <tr key={lead.id} className="relative transition-colors hover:bg-canvas">
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <Link
                      href={`/leads/${lead.id}`}
                      className="font-semibold wrap-anywhere after:absolute after:inset-0 hover:text-accent-strong"
                    >
                      {lead.name || "Unnamed lead"}
                    </Link>
                    <span className="block text-muted">{lead.lead_type || "Loan type not set"}</span>
                  </th>
                  <td className="px-4 py-3">
                    <Score score={lead.lead_score} priority={lead.priority} />
                    {lead.calls_waiting > 0 && (
                      <span className="mt-1 block text-xs text-muted">{plural(lead.calls_waiting, "call")} to analyze</span>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <StatusBadge status={lead.status} />
                  </td>
                  <td className="hidden px-4 py-3 tabular-nums xl:table-cell">
                    {lead.interest_level == null ? "Not set" : `${lead.interest_level}/10`}
                  </td>
                  <td className="hidden px-4 py-3 whitespace-nowrap tabular-nums xl:table-cell">
                    {lead.credit_score ?? "Not set"}
                    {lead.credit_score != null && <span className="text-muted"> · {creditBand(lead.credit_score)}</span>}
                  </td>
                  <td className="hidden px-4 py-3 whitespace-nowrap md:table-cell">
                    {lead.phone ? (
                      <a
                        href={telHref(lead.phone)}
                        aria-label={`Call ${lead.name || "this lead"} on ${lead.phone}`}
                        className="relative z-10 inline-block py-1 text-accent-strong underline-offset-4 hover:underline"
                      >
                        {lead.phone}
                      </a>
                    ) : (
                      "Not set"
                    )}
                  </td>
                  <td className="hidden px-4 py-3 2xl:table-cell">{lead.officer_name || "No calls yet"}</td>
                  <td className="hidden px-4 py-3 whitespace-nowrap md:table-cell" title={formatDate(lead.last_contact_date)}>
                    {contactAge(lead.last_contact_date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : leads.length === 0 ? (
          <EmptyState title="No leads yet">New leads appear here once they are added.</EmptyState>
        ) : (
          <EmptyState title={search.trim() ? `No leads match “${search.trim()}” and these filters` : "No leads match these filters"}>
            <Button look="secondary" onClick={clear}>
              Clear search and filters
            </Button>
          </EmptyState>
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Pages of leads" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm tabular-nums text-muted">
            {start + 1}–{start + rows.length} of {found.length.toLocaleString("en-US")}
          </p>
          <div className="flex gap-2">
            {[
              ["Previous", page - 1, page === 1],
              ["Next", page + 1, page === pages],
            ].map(([label, target, disabled]) => (
              <Button
                key={label}
                look="secondary"
                disabled={disabled}
                onClick={() => {
                  setView({ page: String(target) });
                  window.scrollTo(0, 0);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
