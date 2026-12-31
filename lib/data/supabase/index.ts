/**
 * Stage B Supabase Data Adapter (PostgREST / RPC / Storage).
 *
 * Uses standard fetch with zero extra runtime dependencies so Stage A builds
 * stay light and deterministic. Activate once a live Supabase project is
 * provisioned with `supabase/migrations/0001_init.sql` and `DATA_SOURCE=supabase`.
 */
import { validateConsentRecord } from "@/lib/rules/privacy";
import { getStageMoveError } from "@/lib/rules/stages";
import type { ShortlistDecision, Stage } from "@/lib/types";
import { getSupabaseConfig } from "./env";

export interface MoveStageRemoteInput {
  accessToken: string;
  applicationId: string;
  fromStage: Stage;
  toStage: Stage;
  expectedVersion: number;
  note?: string;
}

export interface SubmitDecisionRemoteInput {
  applicationId: string;
  decision: Exclude<ShortlistDecision, "pending">;
  comment?: string;
}

export interface ConsentRemoteInput {
  accessToken: string;
  agencyId: string;
  candidateId: string;
  consentVersion: string;
  accepted: boolean;
  source?: string;
}

function requireConfig() {
  const res = getSupabaseConfig();
  if (!res.ok) {
    throw new Error(
      `Stage B Supabase config missing: ${res.missing.join(", ")}. Set them in .env.local before enabling DATA_SOURCE=supabase.`,
    );
  }
  return res.config;
}

async function rpcRequest<T>(
  fnName: string,
  payload: Record<string, unknown>,
  accessToken?: string,
): Promise<T> {
  const config = requireConfig();
  const res = await fetch(`${config.url}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.anonKey,
      Authorization: `Bearer ${accessToken ?? config.anonKey}`,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase RPC ${fnName} failed (${res.status}): ${body}`);
  }

  return (await res.json()) as T;
}

export async function moveApplicationStageRemote(input: MoveStageRemoteInput) {
  // Enforce shared transition rules before making the network request
  const ruleError = getStageMoveError(input.fromStage, input.toStage);
  if (ruleError) {
    return { ok: false as const, error: ruleError };
  }

  const updated = await rpcRequest<{ id: string; stage: Stage; version: number }>(
    "move_application_stage",
    {
      p_application_id: input.applicationId,
      p_to_stage: input.toStage,
      p_expected_version: input.expectedVersion,
      p_note: input.note ?? null,
    },
    input.accessToken,
  );

  return { ok: true as const, data: updated };
}

export interface PublicShortlistPayload {
  token: string;
  expiresAt: string;
  job: {
    title: string;
    location: string;
    category: string;
  };
  client: {
    name: string;
    contactName: string;
  };
  items: {
    applicationId: string;
    decision: ShortlistDecision;
    comment: string;
    decidedAt: string | null;
    candidate: {
      fullName: string;
      currentRole: string;
      expMonths: number;
      city: string;
      noticeDays: number;
      skills: string[];
      languages: string[];
      certifications: string[];
      summary: string;
    };
  }[];
}

export async function getPublicShortlistRemote(
  token: string,
): Promise<PublicShortlistPayload | null> {
  return rpcRequest<PublicShortlistPayload | null>("get_public_shortlist", {
    p_token: token,
  });
}

export async function submitShortlistDecisionsRemote(
  token: string,
  decisions: SubmitDecisionRemoteInput[],
) {
  return rpcRequest<{
    accepted: number;
    rejected: number;
    decisions: { candidateName: string; decision: ShortlistDecision; comment?: string }[];
  }>("submit_shortlist_decisions", {
    p_token: token,
    p_decisions: decisions,
  });
}

export interface PublicOpenJob {
  id: string;
  title: string;
  category: string;
  location: string;
  openings: number;
  joinedCount?: number;
  remainingOpenings?: number;
  compensation: string;
  summary: string;
  clientName: string;
  createdAt: string;
}

export async function listOpenJobsRemote(params?: {
  query?: string;
  location?: string;
  category?: string;
  limit?: number;
}): Promise<PublicOpenJob[]> {
  return rpcRequest<PublicOpenJob[]>("list_open_jobs", {
    p_query: params?.query?.trim() || null,
    p_location: params?.location?.trim() || null,
    p_category: params?.category?.trim() || null,
    p_limit: params?.limit ?? 25,
  });
}

export async function getOpenJobBySlugRemote(
  slug: string,
): Promise<PublicOpenJob | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;
  try {
    return await rpcRequest<PublicOpenJob | null>("get_open_job_by_slug", {
      p_slug: cleanSlug,
    });
  } catch (err) {
    // Graceful fallback before migration 0010 is applied on live Supabase.
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("PGRST202") || msg.includes("(404)")) {
      const items = await listOpenJobsRemote({ limit: 100 });
      return items.find((job) => job.id === cleanSlug) ?? null;
    }
    throw err;
  }
}

export async function recordConsentRemote(input: ConsentRemoteInput) {
  const validation = validateConsentRecord({
    accepted: input.accepted,
    version: input.consentVersion,
  });
  if (!validation.ok) {
    return { ok: false as const, error: validation.error };
  }

  const config = requireConfig();
  const res = await fetch(`${config.url}/rest/v1/consent_records`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
      apikey: config.anonKey,
      Authorization: `Bearer ${input.accessToken}`,
    },
    body: JSON.stringify({
      agency_id: input.agencyId,
      candidate_id: input.candidateId,
      consent_version: input.consentVersion,
      source: input.source ?? "candidate_portal",
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to record consent (${res.status}): ${body}`);
  }

  return { ok: true as const, data: await res.json() };
}

export async function createSignedResumeUrlRemote(
  storagePath: string,
  accessToken: string,
  expiresInSeconds = 300,
): Promise<string> {
  const config = requireConfig();
  const cleanPath = storagePath.replace(/^\/+/, "");
  const res = await fetch(
    `${config.url}/storage/v1/object/sign/resumes/${cleanPath}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    },
  );

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Signed resume URL failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as { signedURL?: string };
  if (!data.signedURL) {
    throw new Error("Signed URL response missing signedURL field.");
  }

  return `${config.url}/storage/v1${data.signedURL}`;
}
