export type Stage =
  | "sourced"
  | "screened"
  | "submitted"
  | "client_shortlisted"
  | "interview"
  | "offer"
  | "joined"
  | "rejected"
  | "withdrawn";

export type DemoRole = "recruiter" | "candidate" | "client";

export type JobStatus = "open" | "on_hold" | "closed";

export type ShortlistDecision = "pending" | "accepted" | "rejected";

export interface Recruiter {
  id: string;
  fullName: string;
  email: string;
  role: "lead" | "recruiter";
  initials: string;
}

export interface Client {
  id: string;
  name: string;
  country: string;
  sector: string;
  contactName: string;
  contactEmail: string;
}

export interface Job {
  id: string;
  clientId: string;
  title: string;
  category: string;
  location: string;
  openings: number;
  status: JobStatus;
  assignedRecruiterId: string;
  createdAt: string;
  summary: string;
  compensation: string;
}

export interface ParsedResume {
  fileName: string;
  storagePath?: string;
  uploadedAt: string;
  status: "uploaded" | "parsed" | "failed";
  summary: string;
  skills: string[];
  experience: {
    role: string;
    company: string;
    period: string;
    highlights: string;
  }[];
  education: {
    degree: string;
    institution: string;
    year: string;
  }[];
  languages: string[];
  certifications: string[];
  confirmed: boolean;
}

export interface Candidate {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  currentRole: string;
  expMonths: number;
  noticeDays: number;
  expectedCtc: string;
  skills: string[];
  parsedResume: ParsedResume;
}

export interface StageHistoryEntry {
  id: string;
  applicationId: string;
  fromStage: Stage | null;
  toStage: Stage;
  changedBy: string;
  at: string;
  note?: string;
}

export interface NoteEntry {
  id: string;
  applicationId: string;
  body: string;
  authorId: string;
  authorName: string;
  at: string;
}

export interface Application {
  id: string;
  jobId: string;
  candidateId: string;
  stage: Stage;
  stageEnteredAt: string;
  version: number;
  resumeId?: string;
  interviewAt?: string;
  history: StageHistoryEntry[];
  notes: NoteEntry[];
}

export type InterviewMode = "video" | "phone" | "onsite";

export interface InterviewScheduleInput {
  applicationId: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: InterviewMode;
  meetingUrl?: string;
  interviewerName?: string;
}

export interface ShortlistItem {
  applicationId: string;
  decision: ShortlistDecision;
  comment: string;
  decidedAt?: string;
}

export interface Shortlist {
  id: string;
  token: string;
  jobId: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  items: ShortlistItem[];
}

export interface RecruiterNotification {
  id: string;
  kind: "client_decision" | "candidate_update";
  title: string;
  description: string;
  href: string;
  at: string;
  read: boolean;
  decisions?: {
    candidateName: string;
    decision: ShortlistDecision;
    comment?: string;
  }[];
}

export interface PipelineCardData {
  application: Application;
  candidate: Candidate;
  daysInStage: number;
  shortlistDecision?: ShortlistDecision;
}

export interface PipelineData {
  job: Job;
  client: Client;
  recruiter: Recruiter;
  columns: Record<Stage, PipelineCardData[]>;
  pendingShortlist?: Shortlist;
}

export interface DashboardSummary {
  openJobsCount: number;
  candidatesInPipeline: number;
  interviewsThisWeek: number;
  joiningsThisMonth: number;
  jobRows: {
    job: Job;
    client: Client;
    recruiter: Recruiter;
    totalApplications: number;
    stageCounts: Record<Stage, number>;
  }[];
  upcomingInterviews: {
    application: Application;
    candidate: Candidate;
    job: Job;
    client: Client;
  }[];
  pendingShortlists: {
    shortlist: Shortlist;
    job: Job;
    client: Client;
    pendingCount: number;
    totalCount: number;
  }[];
}
