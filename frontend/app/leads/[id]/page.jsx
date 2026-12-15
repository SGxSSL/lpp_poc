import { Suspense } from "react";
import { PageLoading } from "@/components/PageState";
import LeadView from "./LeadView";

export const metadata = { title: "Lead" };

export default function LeadPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading the lead..." />}>
      <LeadView />
    </Suspense>
  );
}
