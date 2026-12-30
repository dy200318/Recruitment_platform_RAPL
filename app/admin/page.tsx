import { RecruiterGuard } from "@/components/auth/recruiter-guard";
import { AdminView } from "@/components/admin/admin-view";

export default function AdminPage() {
  return (
    <RecruiterGuard>
      <AdminView />
    </RecruiterGuard>
  );
}
