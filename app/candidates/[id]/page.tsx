import { RecruiterGuard } from "@/components/auth/recruiter-guard";
import { CandidateProfileView } from "@/components/candidate/candidate-profile-view";
import { getCandidateIds } from "@/lib/data";

export function generateStaticParams() {
  return getCandidateIds().map((id) => ({ id }));
}

export default async function CandidatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RecruiterGuard>
      <CandidateProfileView candidateId={id} />
    </RecruiterGuard>
  );
}
