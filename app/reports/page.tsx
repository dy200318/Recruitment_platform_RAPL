import { RecruiterGuard } from "@/components/auth/recruiter-guard";
import { ReportsView } from "@/components/reports/reports-view";

export default function ReportsPage() {
  return (
    <RecruiterGuard>
      <ReportsView />
    </RecruiterGuard>
  );
}
