import type { Candidate } from "@/lib/types";

export const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_RESUME_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

const ALLOWED_RESUME_EXT = /\.(pdf|docx)$/i;

export interface PublicShortlistCandidate {
  fullName: string;
  currentRole: string;
  expMonths: number;
  city: string;
  noticeDays: number;
  skills: string[];
  languages: string[];
  certifications: string[];
  summary: string;
}

/**
 * Single source of truth for client-visible candidate fields.
 * Explicitly omits email, phone, expectedCtc, and private recruiter notes.
 */
export function projectPublicShortlistCandidate(
  candidate: Candidate,
): PublicShortlistCandidate {
  return {
    fullName: candidate.fullName,
    currentRole: candidate.currentRole,
    expMonths: candidate.expMonths,
    city: candidate.city,
    noticeDays: candidate.noticeDays,
    skills: [...candidate.skills],
    languages: [...candidate.parsedResume.languages],
    certifications: [...candidate.parsedResume.certifications],
    summary: candidate.parsedResume.summary,
  };
}

export interface ResumeUploadValidationInput {
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
}

export function validateResumeUpload(
  input: ResumeUploadValidationInput,
): { ok: true } | { ok: false; error: string } {
  const name = input.fileName.trim();
  if (!name || !ALLOWED_RESUME_EXT.test(name)) {
    return {
      ok: false,
      error: "Only PDF or DOCX resumes are accepted.",
    };
  }

  if (
    input.mimeType &&
    !(ALLOWED_RESUME_MIME_TYPES as readonly string[]).includes(input.mimeType)
  ) {
    return {
      ok: false,
      error: "Invalid file type. Upload a valid PDF or DOCX document.",
    };
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      ok: false,
      error: "The selected file appears to be empty.",
    };
  }

  if (input.sizeBytes > MAX_RESUME_BYTES) {
    return {
      ok: false,
      error: "File exceeds the 5 MB limit. Please upload a smaller PDF or DOCX.",
    };
  }

  return { ok: true };
}

export function validateConsentRecord(input: {
  accepted: boolean;
  version: string;
}): { ok: true } | { ok: false; error: string } {
  if (!input.accepted) {
    return {
      ok: false,
      error: "Explicit consent is required before saving profile or resume data.",
    };
  }

  if (!input.version.trim()) {
    return {
      ok: false,
      error: "Consent version is required for audit logging.",
    };
  }

  return { ok: true };
}
