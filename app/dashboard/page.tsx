import { RecruiterGuard } from "@/components/auth/recruiter-guard";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export default function DashboardPage() {
  return (
    <RecruiterGuard>
      <DashboardView />
    </RecruiterGuard>
  );
}
