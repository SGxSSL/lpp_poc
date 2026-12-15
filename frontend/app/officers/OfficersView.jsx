"use client";

import { useState } from "react";
import Link from "next/link";
import { PageError, PageLoading } from "@/components/PageState";
import { Button, EmptyState, PageHeader, SearchBox, SortHeader } from "@/components/ui";
import { formatDate, plural } from "@/lib/format";
import { compareBy } from "@/lib/leads";
import { useLoad } from "@/lib/useLoad";
import { getOfficers } from "@/services/officerService";

const COLUMNS = [
  { label: "Name", column: "name" },
  { label: "Region", column: "region", className: "hidden sm:table-cell" },
  { label: "Specialty", column: "specialty" },
  { label: "Experience", column: "experience_years", firstDirection: "desc", className: "hidden md:table-cell" },
  { label: "Added", column: "created_at", firstDirection: "desc", className: "hidden md:table-cell" },
];

export default function OfficersView() {
  const { data: officers, loading, error, retry } = useLoad(getOfficers);
  const [{ sort, dir }, setSort] = useState({ sort: "name", dir: "asc" });
  const [search, setSearch] = useState("");

  if (loading) return <PageLoading title="Officers" label="Loading officers..." />;
  if (error) return <PageError title="Officers" error={error} retry={retry} />;

  const query = search.trim().toLowerCase();
  const found = officers
    .filter((o) => [o.name, o.region, o.specialty].some((v) => v?.toLowerCase().includes(query)))
    .sort(compareBy(sort, dir));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Officers">
          <span role="status">
            {query ? `${found.length} of ${plural(officers.length, "officer")}` : plural(officers.length, "officer")}
          </span>
        </PageHeader>
        <SearchBox label="Search name, region or specialty" value={search} onChange={setSearch} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        {found.length > 0 ? (
          <table className="w-full text-sm">
            <caption className="sr-only">Officers. Use the column buttons to sort.</caption>
            <thead className="border-b border-line bg-canvas text-muted">
              <tr>
                {COLUMNS.map((column) => (
                  <SortHeader
                    key={column.column}
                    {...column}
                    sort={sort}
                    dir={dir}
                    onSort={(nextSort, nextDir) => setSort({ sort: nextSort, dir: nextDir })}
                  />
                ))}
                <th scope="col" className="px-4 text-left font-medium">
                  Leads
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {found.map((officer) => (
                <tr key={officer.id}>
                  <th scope="row" className="px-4 py-3 text-left font-semibold wrap-anywhere">
                    {officer.name}
                  </th>
                  <td className="hidden px-4 py-3 sm:table-cell">{officer.region || "Not set"}</td>
                  <td className="px-4 py-3">{officer.specialty || "Not set"}</td>
                  <td className="hidden px-4 py-3 tabular-nums md:table-cell">
                    {officer.experience_years == null ? "Not set" : plural(officer.experience_years, "year")}
                  </td>
                  <td className="hidden px-4 py-3 whitespace-nowrap md:table-cell">{formatDate(officer.created_at)}</td>
                  <td className="px-4">
                    <Link
                      href={`/leads?officer=${encodeURIComponent(officer.name)}`}
                      aria-label={`View leads of ${officer.name}`}
                      className="inline-flex min-h-11 items-center text-accent-strong underline underline-offset-4"
                    >
                      View leads
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : officers.length === 0 ? (
          <EmptyState title="No officers yet">They appear here once they are added.</EmptyState>
        ) : (
          <EmptyState title={`No officers match “${search.trim()}”`}>
            <Button look="secondary" onClick={() => setSearch("")}>
              Clear search
            </Button>
          </EmptyState>
        )}
      </div>
    </div>
  );
}
