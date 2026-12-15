import { Suspense } from "react";
import { PageLoading } from "@/components/PageState";
import LeadsView from "./LeadsView";

export const metadata = { title: "Leads" };

export default function LeadsPage() {
  return (
    <Suspense fallback={<PageLoading title="Leads" label="Loading leads..." />}>
      <LeadsView />
    </Suspense>
  );
}
