import { RecruiterGuard } from "@/components/auth/recruiter-guard";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export default function HomePage() {
  return (
    <RecruiterGuard>
      <DashboardView />
    </RecruiterGuard>
  );
}
