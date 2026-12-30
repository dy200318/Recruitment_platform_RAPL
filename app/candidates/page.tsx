import { RecruiterGuard } from "@/components/auth/recruiter-guard";
import { CandidateDirectoryView } from "@/components/candidate/candidate-directory-view";

export default function CandidatesPage() {
  return (
    <RecruiterGuard>
      <CandidateDirectoryView />
    </RecruiterGuard>
  );
}
