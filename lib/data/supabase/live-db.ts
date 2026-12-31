/**
 * Stage B live browser/server CRUD adapter against Supabase PostgREST + RPC.
 * Uses only the public URL + publishable key + user's JWT (never service_role).
 * Maps Supabase UUID rows cleanly into the app's existing MockDatabase shape.
 */
import type {
  Application,
  Candidate,
  Client,
  InterviewMode,
  Job,
  NoteEntry,
  Recruiter,
  RecruiterNotification,
  Shortlist,
  ShortlistDecision,
  ShortlistItem,
  Stage,
  StageHistoryEntry,
} from "@/lib/types";
import type { MockDatabase } from "@/lib/data/mock";
import {
  buildOutboxEventInput,
  type OutboxEventPayloadInput,
  type OutboxEventStatus,
} from "@/lib/rules/outbox";
import { getSupabaseConfig } from "./env";
import { getAuthenticatedUser } from "./auth";

export interface LiveIdMaps {
  agencyId: string;
  currentRecruiterId: string | null;
  currentRecruiterName: string;
  jobUuidBySlug: Record<string, string>;
  jobSlugByUuid: Record<string, string>;
  resumeIdByCandidateId: Record<string, string>;
}

export interface MyApplicationItem {
  id: string;
  jobSlug: string;
  jobTitle: string;
  clientName: string;
  location: string;
  category: string;
  compensation: string;
  jobStatus: "open" | "on_hold" | "closed";
  stage: Stage;
  stageEnteredAt: string;
  interviewAt?: string;
}

export interface LiveLoadResult {
  db: MockDatabase;
  notifications: RecruiterNotification[];
  myApplications: MyApplicationItem[];
  meta: LiveIdMaps;
  userEmail: string;
}

function getHeaders(
  accessToken?: string,
  extra?: Record<string, string>,
  includeContentType = true,
) {
  const res = getSupabaseConfig();
  if (!res.ok) {
    throw new Error(`Supabase config missing: ${res.missing.join(", ")}`);
  }
  const headers: Record<string, string> = {
    apikey: res.config.anonKey,
    Authorization: `Bearer ${accessToken ?? res.config.anonKey}`,
    ...extra,
  };
  if (includeContentType) {
    headers["Content-Type"] = "application/json";
  }
  return {
    baseUrl: res.config.url,
    headers,
  };
}

export async function parseSupabaseResponseBody<T>(res: Response): Promise<T> {
  if (res.status === 204 || res.status === 205) {
    return undefined as T;
  }
  const text = await res.text();
  if (!text.trim()) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

async function sbGet<T>(path: string, accessToken: string): Promise<T> {
  const { baseUrl, headers } = getHeaders(accessToken, undefined, false);
  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase GET ${path} failed (${res.status}): ${body}`);
  }
  return parseSupabaseResponseBody<T>(res);
}

export async function sbGetAll<T>(
  path: string,
  accessToken: string,
  pageSize = 1000,
  maxPages = 20,
): Promise<T[]> {
  const { baseUrl, headers } = getHeaders(accessToken, undefined, false);
  const rows: T[] = [];

  for (let page = 0; page < maxPages; page++) {
    const start = page * pageSize;
    const end = start + pageSize - 1;
    const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
      headers: {
        ...headers,
        Range: `${start}-${end}`,
        "Range-Unit": "items",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Supabase GET ${path} failed (${res.status}): ${body}`);
    }
    const chunk = await parseSupabaseResponseBody<T[]>(res);
    if (!Array.isArray(chunk) || chunk.length === 0) break;
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }

  return rows;
}

async function sbPost<T>(
  path: string,
  payload: unknown,
  accessToken: string,
  prefer = "return=representation",
): Promise<T> {
  const { baseUrl, headers } = getHeaders(accessToken, { Prefer: prefer });
  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase POST ${path} failed (${res.status}): ${body}`);
  }
  return parseSupabaseResponseBody<T>(res);
}

async function sbPatch<T>(
  path: string,
  payload: unknown,
  accessToken: string,
  prefer = "return=representation",
): Promise<T> {
  const { baseUrl, headers } = getHeaders(accessToken, { Prefer: prefer });
  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase PATCH ${path} failed (${res.status}): ${body}`);
  }
  return parseSupabaseResponseBody<T>(res);
}

async function sbDelete<T = void>(
  path: string,
  accessToken: string,
  prefer = "return=minimal",
): Promise<T> {
  const { baseUrl, headers } = getHeaders(
    accessToken,
    { Prefer: prefer },
    false,
  );
  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method: "DELETE",
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase DELETE ${path} failed (${res.status}): ${body}`);
  }
  return parseSupabaseResponseBody<T>(res);
}

interface DbRecruiter {
  id: string;
  agency_id: string;
  auth_user_id: string | null;
  full_name: string;
  email: string;
  role: "admin" | "lead" | "recruiter";
  initials: string;
}

interface DbClient {
  id: string;
  name: string;
  country: string;
  sector: string;
  contact_name: string;
  contact_email: string;
}

interface DbJob {
  id: string;
  client_id: string;
  assigned_recruiter_id: string | null;
  slug: string;
  title: string;
  category: string;
  location: string;
  openings: number;
  status: "open" | "on_hold" | "closed";
  created_at: string;
  summary: string;
  compensation: string;
}

interface DbCandidate {
  id: string;
  agency_id: string;
  full_name: string;
  email: string;
  phone: string;
  city: string;
  current_title: string;
  exp_months: number;
  notice_days: number;
  expected_ctc: string;
  skills: string[];
  languages: string[];
  certifications: string[];
}

interface DbParsedResume {
  id: string;
  candidate_id: string;
  storage_path: string;
  file_name: string;
  uploaded_at: string;
  parse_status: "uploaded" | "parsed" | "failed";
  summary: string;
  skills: string[];
  experience: Candidate["parsedResume"]["experience"];
  education: Candidate["parsedResume"]["education"];
  languages: string[];
  certifications: string[];
  confirmed: boolean;
}

interface DbApplication {
  id: string;
  job_id: string;
  candidate_id: string;
  stage: Stage;
  stage_entered_at: string;
  version: number;
  interview_at: string | null;
}

interface DbStageHistory {
  id: string;
  application_id: string;
  from_stage: Stage | null;
  to_stage: Stage;
  changed_by: string;
  at: string;
  note: string | null;
}

interface DbNote {
  id: string;
  application_id: string;
  body: string;
  author_id: string | null;
  author_name: string;
  at: string;
}

interface DbShortlist {
  id: string;
  token: string;
  job_id: string;
  created_by_name: string;
  created_at: string;
  expires_at: string;
}

interface DbShortlistItem {
  shortlist_id: string;
  application_id: string;
  decision: ShortlistDecision;
  comment: string;
  decided_at: string | null;
}

interface DbNotification {
  id: string;
  kind: "client_decision" | "candidate_update";
  title: string;
  description: string;
  href: string;
  decisions: RecruiterNotification["decisions"];
  read: boolean;
  created_at: string;
}

export async function fetchLiveDatabase(
  accessToken: string,
  options?: { roleHint?: "recruiter" | "candidate" | null },
): Promise<LiveLoadResult> {
  let user: Awaited<ReturnType<typeof getAuthenticatedUser>>;
  let rawRecruiters: DbRecruiter[];
  let rawClients: DbClient[] = [];
  let rawJobs: DbJob[] = [];
  let rawCandidates: DbCandidate[];
  let rawResumes: DbParsedResume[];
  let rawApplications: DbApplication[];
  let rawHistory: DbStageHistory[] = [];
  let rawNotes: DbNote[] = [];
  let rawShortlists: DbShortlist[] = [];
  let rawShortlistItems: DbShortlistItem[] = [];
  let rawNotifications: DbNotification[];
  let prefetchedMyApps: MyApplicationItem[] | null = null;

  if (options?.roleHint === "candidate") {
    // Candidates skip 6 recruiter-only tables (+ 6 CORS preflights) while
    // running auth verification in parallel in a single roundtrip.
    [
      user,
      rawRecruiters,
      rawCandidates,
      rawResumes,
      rawApplications,
      rawNotifications,
      prefetchedMyApps,
    ] = await Promise.all([
      getAuthenticatedUser(accessToken),
      sbGet<DbRecruiter[]>("recruiters?order=created_at.asc", accessToken),
      sbGetAll<DbCandidate>("candidates?order=created_at.desc,id.desc", accessToken),
      sbGetAll<DbParsedResume>(
        "parsed_resumes?order=uploaded_at.desc,id.desc",
        accessToken,
      ),
      sbGetAll<DbApplication>("applications?order=created_at.desc,id.desc", accessToken),
      sbGet<DbNotification[]>(
        "notifications?order=created_at.desc&limit=30",
        accessToken,
      ),
      fetchMyApplicationsLive(accessToken).catch(() => []),
    ]);

    if (!user) {
      throw new Error("Session expired. Please sign in again.");
    }
    const authenticatedUserId = user.id;

    // Safety net: if a cached hint is stale and the user is actually a recruiter,
    // immediately hydrate the remaining recruiter tables.
    if (rawRecruiters.some((r) => r.auth_user_id === authenticatedUserId)) {
      [
        rawClients,
        rawJobs,
        rawHistory,
        rawNotes,
        rawShortlists,
        rawShortlistItems,
      ] = await Promise.all([
        sbGet<DbClient[]>("clients?order=created_at.asc", accessToken),
        sbGet<DbJob[]>("jobs?order=created_at.asc", accessToken),
        sbGetAll<DbStageHistory>("stage_history?order=at.desc,id.desc", accessToken),
        sbGetAll<DbNote>("notes?order=at.desc,id.desc", accessToken),
        sbGetAll<DbShortlist>("shortlists?order=created_at.desc,id.desc", accessToken),
        sbGetAll<DbShortlistItem>(
          "shortlist_items?order=shortlist_id.asc,application_id.asc",
          accessToken,
        ),
      ]);
      prefetchedMyApps = null;
    }
  } else {
    // Run GoTrue /auth/v1/user verification in parallel with PostgREST fetches
    // to eliminate a serial roundtrip on every hard page load and refresh.
    [
      user,
      rawRecruiters,
      rawClients,
      rawJobs,
      rawCandidates,
      rawResumes,
      rawApplications,
      rawHistory,
      rawNotes,
      rawShortlists,
      rawShortlistItems,
      rawNotifications,
    ] = await Promise.all([
      getAuthenticatedUser(accessToken),
      sbGet<DbRecruiter[]>("recruiters?order=created_at.asc", accessToken),
      sbGet<DbClient[]>("clients?order=created_at.asc", accessToken),
      sbGet<DbJob[]>("jobs?order=created_at.asc", accessToken),
      sbGetAll<DbCandidate>("candidates?order=created_at.desc,id.desc", accessToken),
      sbGetAll<DbParsedResume>(
        "parsed_resumes?order=uploaded_at.desc,id.desc",
        accessToken,
      ),
      sbGetAll<DbApplication>("applications?order=created_at.desc,id.desc", accessToken),
      sbGetAll<DbStageHistory>("stage_history?order=at.desc,id.desc", accessToken),
      sbGetAll<DbNote>("notes?order=at.desc,id.desc", accessToken),
      sbGetAll<DbShortlist>("shortlists?order=created_at.desc,id.desc", accessToken),
      sbGetAll<DbShortlistItem>(
        "shortlist_items?order=shortlist_id.asc,application_id.asc",
        accessToken,
      ),
      sbGet<DbNotification[]>(
        "notifications?order=created_at.desc&limit=30",
        accessToken,
      ),
    ]);

    if (!user) {
      throw new Error("Session expired. Please sign in again.");
    }
  }

  const currentRec = rawRecruiters.find((r) => r.auth_user_id === user.id);
  const agencyId =
    currentRec?.agency_id ??
    rawRecruiters[0]?.agency_id ??
    rawCandidates[0]?.agency_id ??
    "";

  const jobUuidBySlug: Record<string, string> = {};
  const jobSlugByUuid: Record<string, string> = {};
  for (const j of rawJobs) {
    jobUuidBySlug[j.slug] = j.id;
    jobSlugByUuid[j.id] = j.slug;
  }

  const recruiters: Recruiter[] = rawRecruiters.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    email: r.email,
    role: r.role === "admin" ? "lead" : r.role,
    initials: r.initials,
  }));

  const clients: Client[] = rawClients.map((c) => ({
    id: c.id,
    name: c.name,
    country: c.country,
    sector: c.sector,
    contactName: c.contact_name,
    contactEmail: c.contact_email,
  }));

  const jobs: Job[] = rawJobs.map((j) => ({
    id: j.slug,
    clientId: j.client_id,
    title: j.title,
    category: j.category,
    location: j.location,
    openings: j.openings,
    status: j.status,
    assignedRecruiterId: j.assigned_recruiter_id ?? recruiters[0]?.id ?? "",
    createdAt: j.created_at,
    summary: j.summary,
    compensation: j.compensation,
  }));

  const latestResumeByCand = new Map<string, DbParsedResume>();
  const resumeIdByCandidateId: Record<string, string> = {};
  for (const pr of rawResumes) {
    if (!latestResumeByCand.has(pr.candidate_id)) {
      latestResumeByCand.set(pr.candidate_id, pr);
      resumeIdByCandidateId[pr.candidate_id] = pr.id;
    }
  }

  const candidates: Candidate[] = rawCandidates.map((c) => {
    const pr = latestResumeByCand.get(c.id);
    return {
      id: c.id,
      fullName: c.full_name,
      email: c.email,
      phone: c.phone,
      city: c.city,
      currentRole: c.current_title,
      expMonths: c.exp_months,
      noticeDays: c.notice_days,
      expectedCtc: c.expected_ctc,
      skills: c.skills ?? [],
      parsedResume: {
        fileName: pr?.file_name ?? "No resume uploaded",
        storagePath: pr?.storage_path || undefined,
        uploadedAt: pr?.uploaded_at ?? "",
        status: pr?.parse_status ?? "uploaded",
        summary: pr?.summary ?? "Resume not uploaded yet.",
        skills: pr?.skills ?? c.skills ?? [],
        experience: Array.isArray(pr?.experience) ? pr.experience : [],
        education: Array.isArray(pr?.education) ? pr.education : [],
        languages: pr?.languages ?? c.languages ?? [],
        certifications: pr?.certifications ?? c.certifications ?? [],
        confirmed: pr?.confirmed ?? false,
      },
    };
  });

  const historyByApp = new Map<string, StageHistoryEntry[]>();
  for (const h of rawHistory) {
    const list = historyByApp.get(h.application_id) ?? [];
    list.push({
      id: h.id,
      applicationId: h.application_id,
      fromStage: h.from_stage,
      toStage: h.to_stage,
      changedBy: h.changed_by,
      at: h.at,
      note: h.note ?? undefined,
    });
    historyByApp.set(h.application_id, list);
  }

  const notesByApp = new Map<string, NoteEntry[]>();
  for (const n of rawNotes) {
    const list = notesByApp.get(n.application_id) ?? [];
    list.push({
      id: n.id,
      applicationId: n.application_id,
      body: n.body,
      authorId: n.author_id ?? "",
      authorName: n.author_name,
      at: n.at,
    });
    notesByApp.set(n.application_id, list);
  }

  const applications: Application[] = rawApplications.map((a) => ({
    id: a.id,
    jobId: jobSlugByUuid[a.job_id] ?? a.job_id,
    candidateId: a.candidate_id,
    stage: a.stage,
    stageEnteredAt: a.stage_entered_at,
    version: a.version,
    interviewAt: a.interview_at ?? undefined,
    history: historyByApp.get(a.id) ?? [],
    notes: notesByApp.get(a.id) ?? [],
  }));

  const itemsByShortlist = new Map<string, ShortlistItem[]>();
  for (const item of rawShortlistItems) {
    const list = itemsByShortlist.get(item.shortlist_id) ?? [];
    list.push({
      applicationId: item.application_id,
      decision: item.decision,
      comment: item.comment,
      decidedAt: item.decided_at ?? undefined,
    });
    itemsByShortlist.set(item.shortlist_id, list);
  }

  const shortlists: Shortlist[] = rawShortlists.map((s) => ({
    id: s.id,
    token: s.token,
    jobId: jobSlugByUuid[s.job_id] ?? s.job_id,
    createdBy: s.created_by_name,
    createdAt: s.created_at,
    expiresAt: s.expires_at,
    items: itemsByShortlist.get(s.id) ?? [],
  }));

  const notifications: RecruiterNotification[] = rawNotifications.map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    description: n.description,
    href: n.href,
    at: n.created_at,
    read: n.read,
    decisions: Array.isArray(n.decisions) ? n.decisions : undefined,
  }));

  const myApplications = currentRec
    ? []
    : (prefetchedMyApps ??
        (await fetchMyApplicationsLive(accessToken).catch(() => [])));

  return {
    db: { recruiters, clients, jobs, candidates, applications, shortlists },
    notifications,
    myApplications,
    meta: {
      agencyId,
      currentRecruiterId: currentRec?.id ?? null,
      currentRecruiterName: currentRec?.full_name ?? user.email ?? "Recruiter",
      jobUuidBySlug,
      jobSlugByUuid,
      resumeIdByCandidateId,
    },
    userEmail: user.email ?? "",
  };
}

export async function addNoteLive(
  accessToken: string,
  input: {
    agencyId: string;
    applicationId: string;
    authorId: string | null;
    authorName: string;
    body: string;
  },
) {
  return sbPost<DbNote[]>(
    "notes",
    {
      agency_id: input.agencyId,
      application_id: input.applicationId,
      author_id: input.authorId,
      author_name: input.authorName,
      body: input.body,
    },
    accessToken,
  );
}

export async function confirmResumeLive(
  accessToken: string,
  resumeId: string,
  confirmedBy: string,
) {
  return sbPatch<DbParsedResume[]>(
    `parsed_resumes?id=eq.${resumeId}`,
    {
      confirmed: true,
      confirmed_by: confirmedBy,
      confirmed_at: new Date().toISOString(),
    },
    accessToken,
  );
}

export async function createShortlistLive(
  accessToken: string,
  input: {
    agencyId: string;
    jobUuid: string;
    token: string;
    createdBy: string | null;
    createdByName: string;
    applicationIds: string[];
  },
) {
  const [created] = await sbPost<DbShortlist[]>(
    "shortlists",
    {
      agency_id: input.agencyId,
      job_id: input.jobUuid,
      token: input.token,
      created_by: input.createdBy,
      created_by_name: input.createdByName,
    },
    accessToken,
  );

  if (!created) {
    throw new Error("Shortlist creation returned empty response.");
  }

  await sbPost(
    "shortlist_items",
    input.applicationIds.map((applicationId) => ({
      shortlist_id: created.id,
      application_id: applicationId,
      decision: "pending",
      comment: "",
    })),
    accessToken,
    "return=minimal",
  );

  return created;
}

export async function markNotificationReadLive(
  accessToken: string,
  notificationId: string,
) {
  return sbPatch(
    `notifications?id=eq.${notificationId}`,
    { read: true },
    accessToken,
    "return=minimal",
  );
}

export async function markAllNotificationsReadLive(
  accessToken: string,
  scope: { agencyId?: string; candidateId?: string },
) {
  const filter = scope.candidateId
    ? `recipient_candidate_id=eq.${scope.candidateId}&read=eq.false`
    : scope.agencyId
      ? `agency_id=eq.${scope.agencyId}&recipient_candidate_id=is.null&read=eq.false`
      : null;
  if (!filter) return;
  return sbPatch(
    `notifications?${filter}`,
    { read: true },
    accessToken,
    "return=minimal",
  );
}

export async function clearNotificationsLive(
  accessToken: string,
  scope: { agencyId?: string; candidateId?: string },
) {
  const filter = scope.candidateId
    ? `recipient_candidate_id=eq.${encodeURIComponent(scope.candidateId)}`
    : scope.agencyId
      ? `agency_id=eq.${encodeURIComponent(scope.agencyId)}&recipient_candidate_id=is.null`
      : null;
  if (!filter) return;
  return sbDelete(`notifications?${filter}`, accessToken, "return=minimal");
}

export async function insertNotificationLive(
  accessToken: string,
  input: {
    agencyId: string;
    recipientRecruiterId?: string | null;
    recipientCandidateId?: string | null;
    kind: "client_decision" | "candidate_update";
    title: string;
    description: string;
    href: string;
  },
) {
  return sbPost(
    "notifications",
    {
      agency_id: input.agencyId,
      recipient_recruiter_id: input.recipientRecruiterId ?? null,
      recipient_candidate_id: input.recipientCandidateId ?? null,
      kind: input.kind,
      title: input.title,
      description: input.description,
      href: input.href,
    },
    accessToken,
    "return=minimal",
  );
}

export async function createCandidateLive(
  accessToken: string,
  input: {
    agencyId: string;
    jobUuid: string;
    changedBy: string;
    fullName: string;
    email: string;
    phone: string;
    city: string;
    currentTitle: string;
    expMonths: number;
    noticeDays: number;
    expectedCtc: string;
    skills: string[];
  },
) {
  const [cand] = await sbPost<DbCandidate[]>(
    "candidates",
    {
      agency_id: input.agencyId,
      full_name: input.fullName,
      email: input.email.toLowerCase(),
      phone: input.phone,
      city: input.city,
      current_title: input.currentTitle,
      exp_months: input.expMonths,
      notice_days: input.noticeDays,
      expected_ctc: input.expectedCtc,
      skills: input.skills,
      languages: ["English"],
      certifications: [],
    },
    accessToken,
  );

  if (!cand) {
    throw new Error("Candidate creation failed.");
  }

  const [app] = await sbPost<DbApplication[]>(
    "applications",
    {
      agency_id: input.agencyId,
      job_id: input.jobUuid,
      candidate_id: cand.id,
      stage: "sourced",
    },
    accessToken,
  );

  if (!app) {
    throw new Error("Application creation failed.");
  }

  await sbPost(
    "stage_history",
    {
      agency_id: input.agencyId,
      application_id: app.id,
      from_stage: null,
      to_stage: "sourced",
      changed_by: input.changedBy,
      note: "Added via live recruiter workspace",
    },
    accessToken,
    "return=minimal",
  );

  return { candidate: cand, application: app };
}

export async function createJobLive(
  accessToken: string,
  input: {
    agencyId: string;
    assignedRecruiterId: string | null;
    clientId?: string;
    newClient?: {
      name: string;
      country: string;
      sector: string;
      contactName: string;
      contactEmail: string;
    };
    slug: string;
    title: string;
    category: string;
    location: string;
    openings: number;
    compensation: string;
    summary: string;
  },
) {
  let targetClientId = input.clientId ?? "";
  if (!targetClientId && input.newClient) {
    const [createdClient] = await sbPost<DbClient[]>(
      "clients",
      {
        agency_id: input.agencyId,
        name: input.newClient.name,
        country: input.newClient.country || "India",
        sector: input.newClient.sector || "General",
        contact_name: input.newClient.contactName || input.newClient.name,
        contact_email:
          input.newClient.contactEmail || "client@example.demo",
      },
      accessToken,
    );
    if (!createdClient) {
      throw new Error("Could not create client record.");
    }
    targetClientId = createdClient.id;
  }

  if (!targetClientId) {
    throw new Error("Select an existing client or add a new client.");
  }

  const [createdJob] = await sbPost<DbJob[]>(
    "jobs",
    {
      agency_id: input.agencyId,
      client_id: targetClientId,
      assigned_recruiter_id: input.assignedRecruiterId,
      slug: input.slug,
      title: input.title,
      category: input.category || "General",
      location: input.location || "Remote",
      openings: Math.max(1, Math.round(input.openings || 1)),
      status: "open",
      compensation: input.compensation,
      summary: input.summary,
    },
    accessToken,
  );

  if (!createdJob) {
    throw new Error("Job creation failed.");
  }

  return createdJob;
}

export async function updateCandidateProfileLive(
  accessToken: string,
  candidateId: string,
  patch: {
    fullName?: string;
    currentTitle?: string;
    city?: string;
    noticeDays?: number;
    expectedCtc?: string;
    skills?: string[];
  },
) {
  const payload: Record<string, unknown> = {};
  if (patch.fullName !== undefined) payload.full_name = patch.fullName;
  if (patch.currentTitle !== undefined) payload.current_title = patch.currentTitle;
  if (patch.city !== undefined) payload.city = patch.city;
  if (patch.noticeDays !== undefined) payload.notice_days = patch.noticeDays;
  if (patch.expectedCtc !== undefined) payload.expected_ctc = patch.expectedCtc;
  if (patch.skills !== undefined) payload.skills = patch.skills;

  return sbPatch<DbCandidate[]>(
    `candidates?id=eq.${candidateId}`,
    payload,
    accessToken,
  );
}

export async function uploadResumeFileLive(
  accessToken: string,
  storagePath: string,
  file: File,
  mimeType: string,
): Promise<void> {
  const res = getSupabaseConfig();
  if (!res.ok) {
    throw new Error(`Supabase config missing: ${res.missing.join(", ")}`);
  }
  const cleanPath = storagePath.replace(/^\/+/, "");
  const response = await fetch(
    `${res.config.url}/storage/v1/object/resumes/${cleanPath}`,
    {
      method: "POST",
      headers: {
        apikey: res.config.anonKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": mimeType,
        "x-upsert": "true",
      },
      body: file,
    },
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resume upload failed (${response.status}): ${body}`);
  }
}

export async function insertParsedResumeLive(
  accessToken: string,
  input: {
    agencyId: string;
    candidateId: string;
    storagePath: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    summary: string;
    skills: string[];
  },
) {
  return sbPost<DbParsedResume[]>(
    "parsed_resumes",
    {
      agency_id: input.agencyId,
      candidate_id: input.candidateId,
      storage_path: input.storagePath,
      file_name: input.fileName,
      mime_type: input.mimeType,
      file_size_bytes: input.fileSizeBytes,
      parse_status: "uploaded",
      summary: input.summary,
      skills: input.skills,
      confirmed: false,
    },
    accessToken,
  );
}

export async function scheduleInterviewLive(
  accessToken: string,
  applicationId: string,
  scheduledAtIso: string | null,
) {
  return sbPatch<DbApplication[]>(
    `applications?id=eq.${applicationId}`,
    { interview_at: scheduledAtIso },
    accessToken,
  );
}

export interface DbInterview {
  id: string;
  agency_id: string;
  application_id: string;
  scheduled_at: string;
  duration_minutes: number;
  mode: InterviewMode;
  meeting_url: string;
  interviewer_name: string;
  status: "scheduled" | "completed" | "cancelled";
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export async function fetchInterviewsForApplicationLive(
  accessToken: string,
  applicationId: string,
): Promise<DbInterview[]> {
  return sbGet<DbInterview[]>(
    `interviews?application_id=eq.${encodeURIComponent(applicationId)}&order=scheduled_at.desc&limit=20`,
    accessToken,
  );
}

export async function createInterviewRecordLive(
  accessToken: string,
  input: {
    agencyId: string;
    applicationId: string;
    scheduledAtIso: string;
    durationMinutes?: number;
    mode?: InterviewMode;
    meetingUrl?: string;
    interviewerName?: string;
    createdBy?: string | null;
  },
): Promise<DbInterview[]> {
  return sbPost<DbInterview[]>(
    "interviews",
    {
      agency_id: input.agencyId,
      application_id: input.applicationId,
      scheduled_at: input.scheduledAtIso,
      duration_minutes: input.durationMinutes ?? 45,
      mode: input.mode ?? "video",
      meeting_url: input.meetingUrl?.trim() ?? "",
      interviewer_name: input.interviewerName?.trim() ?? "",
      status: "scheduled",
      created_by: input.createdBy ?? null,
    },
    accessToken,
  );
}

export async function cancelActiveInterviewsLive(
  accessToken: string,
  applicationId: string,
): Promise<DbInterview[]> {
  return sbPatch<DbInterview[]>(
    `interviews?application_id=eq.${encodeURIComponent(applicationId)}&status=eq.scheduled`,
    { status: "cancelled" },
    accessToken,
  );
}

export interface DbOutboxEvent {
  id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  idempotency_key: string | null;
  payload: Record<string, unknown>;
  status: OutboxEventStatus;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  created_at: string;
  processed_at: string | null;
}

export async function fetchOutboxEventsLive(
  accessToken: string,
  limit = 50,
): Promise<DbOutboxEvent[]> {
  const safeLimit = Math.min(Math.max(Math.round(limit), 1), 100);
  return sbGet<DbOutboxEvent[]>(
    `outbox_events?order=created_at.desc&limit=${safeLimit}`,
    accessToken,
  );
}

export async function enqueueOutboxEventLive(
  accessToken: string,
  input: OutboxEventPayloadInput & { agencyId: string },
): Promise<DbOutboxEvent[]> {
  const normalized = buildOutboxEventInput(input);
  return sbPost<DbOutboxEvent[]>(
    "outbox_events",
    {
      agency_id: input.agencyId,
      ...normalized,
    },
    accessToken,
  );
}

export async function retryOutboxEventLive(
  accessToken: string,
  id: string,
): Promise<DbOutboxEvent[]> {
  return sbPatch<DbOutboxEvent[]>(
    `outbox_events?id=eq.${encodeURIComponent(id)}&status=eq.dead_letter`,
    {
      status: "pending",
      attempts: 0,
      last_error: null,
      processed_at: null,
    },
    accessToken,
  );
}

export async function applyToJobLive(
  accessToken: string,
  input: {
    agencyId: string;
    jobUuid: string;
    candidateId: string;
    changedBy: string;
  },
) {
  const [app] = await sbPost<DbApplication[]>(
    "applications",
    {
      agency_id: input.agencyId,
      job_id: input.jobUuid,
      candidate_id: input.candidateId,
      stage: "sourced",
    },
    accessToken,
  );

  if (!app) {
    throw new Error("Could not create application.");
  }

  await sbPost(
    "stage_history",
    {
      agency_id: input.agencyId,
      application_id: app.id,
      from_stage: null,
      to_stage: "sourced",
      changed_by: input.changedBy,
      note: "Applied via candidate job discovery",
    },
    accessToken,
    "return=minimal",
  );

  return app;
}

export interface DbAuditLog {
  id: string;
  actor_name: string;
  action: string;
  resource_type: string;
  resource_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DbDeletionRequest {
  id: string;
  candidate_id: string;
  reason: string;
  status: "pending" | "in_review" | "completed" | "rejected";
  requested_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

export async function fetchAuditLogsLive(
  accessToken: string,
  limit = 50,
): Promise<DbAuditLog[]> {
  const safeLimit = Math.min(Math.max(Math.round(limit), 1), 100);
  return sbGet<DbAuditLog[]>(
    `audit_logs?order=created_at.desc&limit=${safeLimit}`,
    accessToken,
  );
}

export async function fetchDeletionRequestsLive(
  accessToken: string,
  limit = 50,
): Promise<DbDeletionRequest[]> {
  const safeLimit = Math.min(Math.max(Math.round(limit), 1), 100);
  return sbGet<DbDeletionRequest[]>(
    `deletion_requests?order=requested_at.desc&limit=${safeLimit}`,
    accessToken,
  );
}

export async function fetchGovernanceRecordsLive(accessToken: string): Promise<{
  auditLogs: DbAuditLog[];
  deletionRequests: DbDeletionRequest[];
  outboxEvents: DbOutboxEvent[];
}> {
  const [auditLogs, deletionRequests, outboxEvents] = await Promise.all([
    fetchAuditLogsLive(accessToken),
    fetchDeletionRequestsLive(accessToken),
    fetchOutboxEventsLive(accessToken),
  ]);
  return { auditLogs, deletionRequests, outboxEvents };
}

export async function insertAuditLogLive(
  accessToken: string,
  input: {
    agencyId: string;
    actorName: string;
    action: string;
    resourceType: string;
    resourceId: string;
    metadata?: Record<string, unknown>;
  },
) {
  return sbPost<DbAuditLog[]>(
    "audit_logs",
    {
      agency_id: input.agencyId,
      actor_name: input.actorName,
      action: input.action,
      resource_type: input.resourceType,
      resource_id: input.resourceId,
      metadata: input.metadata ?? {},
    },
    accessToken,
  );
}

export async function createDeletionRequestLive(
  accessToken: string,
  input: {
    agencyId: string;
    candidateId: string;
    reason: string;
  },
) {
  return sbPost<DbDeletionRequest[]>(
    "deletion_requests",
    {
      agency_id: input.agencyId,
      candidate_id: input.candidateId,
      reason: input.reason.trim(),
    },
    accessToken,
  );
}

export async function updateDeletionRequestStatusLive(
  accessToken: string,
  id: string,
  status: "pending" | "in_review" | "completed" | "rejected",
  resolvedBy: string,
) {
  return sbPatch<DbDeletionRequest[]>(
    `deletion_requests?id=eq.${id}`,
    {
      status,
      resolved_by: resolvedBy,
      resolved_at:
        status === "completed" || status === "rejected"
          ? new Date().toISOString()
          : null,
    },
    accessToken,
  );
}

/**
 * Strips PostgREST logic/wildcard control characters so user input cannot
 * break `.or=(...)` or `ilike` filter syntax.
 */
export function escapePostgrestFilterTerm(raw: string): string {
  return raw
    .trim()
    .replace(/[,()*%"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function parseContentRangeTotal(header: string | null): number | null {
  if (!header) return null;
  const parts = header.split("/");
  const totalRaw = parts[1]?.trim();
  if (!totalRaw || totalRaw === "*") return null;
  const total = Number(totalRaw);
  return Number.isInteger(total) && total >= 0 ? total : null;
}

export interface DashboardRpcJobItem {
  id: string;
  title: string;
  category: string;
  location: string;
  openings: number;
  status: "open" | "on_hold" | "closed";
  compensation: string;
  createdAt: string;
  clientName: string;
  recruiterName: string;
  responsesCount: number;
  hotLeadsCount: number;
  matchedDbCount: number;
}

export interface DashboardRpcPage {
  totalJobs: number;
  limit: number;
  offset: number;
  items: DashboardRpcJobItem[];
}

export async function fetchDashboardPageLive(
  accessToken: string,
  params: { limit?: number; offset?: number; query?: string },
): Promise<DashboardRpcPage> {
  const { baseUrl, headers } = getHeaders(accessToken);
  const res = await fetch(`${baseUrl}/rest/v1/rpc/get_job_dashboard_page`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      p_limit: params.limit ?? 5,
      p_offset: params.offset ?? 0,
      p_query: params.query?.trim() || null,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `Supabase RPC get_job_dashboard_page failed (${res.status}): ${body}`,
    );
  }
  return parseSupabaseResponseBody<DashboardRpcPage>(res);
}

export interface LiveCandidateSummaryRow {
  id: string;
  fullName: string;
  city: string;
  currentRole: string;
  expMonths: number;
  noticeDays: number;
  skills: string[];
}

export async function fetchCandidatesPageLive(
  accessToken: string,
  params: {
    query?: string;
    city?: string;
    maxNoticeDays?: number | null;
    limit?: number;
    offset?: number;
  },
): Promise<{ rows: LiveCandidateSummaryRow[]; totalCount: number }> {
  const { baseUrl, headers } = getHeaders(accessToken, {
    Prefer: "count=exact",
  });
  const limit = Math.min(Math.max(Math.round(params.limit ?? 10), 1), 100);
  const offset = Math.max(Math.round(params.offset ?? 0), 0);

  const sp = new URLSearchParams({
    select: "id,full_name,city,current_title,exp_months,notice_days,skills",
    order: "created_at.desc",
    limit: String(limit),
    offset: String(offset),
  });

  const cleanQ = escapePostgrestFilterTerm(params.query ?? "");
  if (cleanQ) {
    sp.set(
      "or",
      `(full_name.ilike.*${cleanQ}*,current_title.ilike.*${cleanQ}*,city.ilike.*${cleanQ}*)`,
    );
  }

  const cleanCity = escapePostgrestFilterTerm(params.city ?? "");
  if (cleanCity) {
    sp.set("city", `ilike.*${cleanCity}*`);
  }

  if (
    params.maxNoticeDays !== null &&
    params.maxNoticeDays !== undefined &&
    Number.isFinite(params.maxNoticeDays)
  ) {
    sp.set("notice_days", `lte.${Math.max(0, Math.round(params.maxNoticeDays))}`);
  }

  const res = await fetch(`${baseUrl}/rest/v1/candidates?${sp.toString()}`, {
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase paginated candidates failed (${res.status}): ${body}`);
  }

  const raw = await parseSupabaseResponseBody<
    {
      id: string;
      full_name: string;
      city: string;
      current_title: string;
      exp_months: number;
      notice_days: number;
      skills: string[];
    }[]
  >(res);

  const rows: LiveCandidateSummaryRow[] = (raw ?? []).map((c) => ({
    id: c.id,
    fullName: c.full_name,
    city: c.city,
    currentRole: c.current_title,
    expMonths: c.exp_months,
    noticeDays: c.notice_days,
    skills: c.skills ?? [],
  }));

  const totalCount =
    parseContentRangeTotal(res.headers.get("content-range")) ?? rows.length;
  return { rows, totalCount };
}

export async function searchCandidateSuggestionsLive(
  accessToken: string,
  query: string,
  limit = 6,
): Promise<LiveCandidateSummaryRow[]> {
  const cleanQ = escapePostgrestFilterTerm(query);
  if (!cleanQ) return [];
  const res = await fetchCandidatesPageLive(accessToken, {
    query: cleanQ,
    limit,
    offset: 0,
  });
  return res.rows;
}

export async function ensureCandidateProfileLive(
  accessToken: string,
  input: { fullName?: string; consentVersion?: string } = {},
): Promise<{
  id: string;
  agencyId: string;
  fullName: string;
  email: string;
}> {
  const { baseUrl, headers } = getHeaders(accessToken);
  const res = await fetch(`${baseUrl}/rest/v1/rpc/ensure_candidate_profile`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      p_full_name: input.fullName?.trim() || null,
      p_consent_version: input.consentVersion?.trim() || null,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not initialize candidate profile (${res.status}): ${body}`);
  }
  return parseSupabaseResponseBody<{
    id: string;
    agencyId: string;
    fullName: string;
    email: string;
  }>(res);
}

export async function fetchMyApplicationsLive(
  accessToken: string,
): Promise<MyApplicationItem[]> {
  const { baseUrl, headers } = getHeaders(accessToken);
  const res = await fetch(`${baseUrl}/rest/v1/rpc/list_my_applications`, {
    method: "POST",
    headers,
    body: JSON.stringify({}),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not load applied jobs (${res.status}): ${body}`);
  }
  const rows = await parseSupabaseResponseBody<MyApplicationItem[]>(res);
  return Array.isArray(rows) ? rows : [];
}

export async function applyToOpenJobRpcLive(
  accessToken: string,
  jobSlug: string,
  resumeId?: string,
): Promise<{
  id: string;
  jobSlug: string;
  jobTitle?: string;
  clientName?: string;
  location?: string;
  stage: Stage;
}> {
  const { baseUrl, headers } = getHeaders(accessToken);
  const res = await fetch(`${baseUrl}/rest/v1/rpc/apply_to_open_job`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      p_job_slug: jobSlug.trim(),
      p_resume_id: resumeId ?? null,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `Could not submit application (${res.status}).`);
  }
  return parseSupabaseResponseBody<{
    id: string;
    jobSlug: string;
    jobTitle?: string;
    clientName?: string;
    location?: string;
    stage: Stage;
  }>(res);
}
