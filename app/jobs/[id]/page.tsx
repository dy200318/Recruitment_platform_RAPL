import { RecruiterGuard } from "@/components/auth/recruiter-guard";
import { PipelineBoard } from "@/components/pipeline/pipeline-board";
import { getJobIds } from "@/lib/data";

export function generateStaticParams() {
  return getJobIds().map((id) => ({ id }));
}

export default async function JobPipelinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RecruiterGuard>
      <PipelineBoard jobId={id} />
    </RecruiterGuard>
  );
}
