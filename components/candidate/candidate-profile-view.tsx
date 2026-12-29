"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  GraduationCap,
  Languages,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  StickyNote,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createSignedResumeUrlRemote } from "@/lib/data/supabase";
import { ALL_STAGES, STAGE_META, getAllowedTargets } from "@/lib/rules/stages";
import { LIVE_TOKEN_KEY, useDemoStore } from "@/lib/store/demo-store";
import type { Stage } from "@/lib/types";
import {
  buildWhatsAppLink,
  cn,
  formatDateTime,
  formatExperience,
  formatShortDate,
  getInitials,
} from "@/lib/utils";

interface CandidateProfileViewProps {
  candidateId: string;
  compact?: boolean;
}

export function CandidateProfileView({
  candidateId,
  compact = false,
}: CandidateProfileViewProps) {
  const {
    db,
    isLiveSupabase,
    addNote,
    moveStage,
    scheduleInterview,
    confirmCandidateResume,
    pushToast,
  } = useDemoStore();
  const [noteText, setNoteText] = useState("");
  const [showSchedule, setShowSchedule] = useState(false);
  const [interviewAtInput, setInterviewAtInput] = useState("");
  const [interviewMode, setInterviewMode] = useState<"video" | "phone" | "onsite">("video");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [scheduling, setScheduling] = useState(false);

  const candidate = db.candidates.find((c) => c.id === candidateId);
  const application = db.applications.find((a) => a.candidateId === candidateId);
  const job = application
    ? db.jobs.find((j) => j.id === application.jobId)
    : undefined;
  const client = job ? db.clients.find((c) => c.id === job.clientId) : undefined;

  const timelineItems = useMemo(() => {
    if (!application) return [];
    const stageEvents = application.history.map((h) => ({
      id: h.id,
      kind: "stage" as const,
      at: h.at,
      author: h.changedBy,
      fromStage: h.fromStage,
      toStage: h.toStage,
      text: h.note,
    }));
    const noteEvents = application.notes.map((n) => ({
      id: n.id,
      kind: "note" as const,
      at: n.at,
      author: n.authorName,
      text: n.body,
    }));
    return [...stageEvents, ...noteEvents].sort((a, b) =>
      b.at.localeCompare(a.at),
    );
  }, [application]);

  if (!candidate) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-900">
            Candidate not found
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This profile is not in the current sample dataset.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-medium text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
        </CardContent>
      </Card>
    );
  }

  const { parsedResume } = candidate;
  const allowedTargets = application
    ? getAllowedTargets(application.stage)
    : [];

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!application || !noteText.trim()) return;
    addNote(application.id, noteText.trim());
    setNoteText("");
    pushToast({
      title: "Note added",
      description: `Saved to ${candidate.fullName}'s timeline (in memory).`,
      variant: "success",
    });
  };

  const handleScheduleInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!application || !interviewAtInput) return;

    const cleanUrl = meetingUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      pushToast({
        title: "Invalid meeting link",
        description: "Meeting URL must start with http:// or https://.",
        variant: "error",
      });
      return;
    }

    setScheduling(true);
    const note = `Interview scheduled (${interviewMode})${cleanUrl ? ` — ${cleanUrl}` : ""}`;
    const res = await scheduleInterview(application.id, interviewAtInput, note);
    setScheduling(false);

    if (!res.ok) {
      pushToast({
        title: "Could not schedule interview",
        description: res.error ?? "Please check the selected date and time.",
        variant: "error",
      });
      return;
    }

    setShowSchedule(false);
    setMeetingUrl("");
  };

  const handleStageChange = (nextStage: Stage) => {
    if (!application || nextStage === application.stage) return;
    const res = moveStage(application.id, nextStage);
    if (!res.ok) {
      pushToast({
        title: "Move blocked",
        description: res.error ?? "This stage move is not allowed.",
        variant: "error",
      });
    } else {
      pushToast({
        title: `Moved to ${STAGE_META[nextStage].label}`,
        description: `${candidate.fullName}'s timeline updated.`,
        variant: "success",
      });
    }
  };

  const handleDownloadResume = async () => {
    if (isLiveSupabase && parsedResume.storagePath) {
      const accessToken =
        typeof window !== "undefined"
          ? window.localStorage.getItem(LIVE_TOKEN_KEY)
          : null;
      if (!accessToken) {
        pushToast({
          title: "Sign in required",
          description: "Sign in to generate a signed URL for this private resume.",
          variant: "warning",
        });
        return;
      }

      try {
        const signedUrl = await createSignedResumeUrlRemote(
          parsedResume.storagePath,
          accessToken,
          300,
        );
        window.open(signedUrl, "_blank", "noopener,noreferrer");
        pushToast({
          title: "Signed CV link opened",
          description: "Expires automatically after 5 minutes.",
          variant: "success",
        });
      } catch (err) {
        pushToast({
          title: "Could not open resume",
          description:
            err instanceof Error
              ? err.message
              : "Signed URL generation failed.",
          variant: "error",
        });
      }
      return;
    }

    const summaryLines = [
      `SAMPLE RESUME — ${candidate.fullName}`,
      `Role: ${candidate.currentRole} (${formatExperience(candidate.expMonths)})`,
      `Location: ${candidate.city} | Notice: ${candidate.noticeDays} days | Expected: ${candidate.expectedCtc}`,
      `Email: ${candidate.email} | Phone: ${candidate.phone}`,
      "",
      "SUMMARY",
      parsedResume.summary,
      "",
      `SKILLS: ${parsedResume.skills.join(", ")}`,
      `LANGUAGES: ${parsedResume.languages.join(", ")}`,
      `CERTIFICATIONS: ${parsedResume.certifications.join(", ") || "None listed"}`,
      "",
      isLiveSupabase
        ? "Note: No file has been uploaded to private Storage for this candidate yet."
        : "Note: Fictional Stage A demo file.",
    ].join("\n");

    const blob = new Blob([summaryLines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = parsedResume.fileName.replace(/\.(pdf|docx)$/i, "_sample.txt");
    a.click();
    URL.revokeObjectURL(url);

    pushToast({
      title: isLiveSupabase
        ? "Summary exported (no PDF uploaded yet)"
        : "Sample resume downloaded",
      description: isLiveSupabase
        ? "Upload a PDF/DOCX in the Candidate Portal to store it privately."
        : "In Stage B, resumes open via short-lived signed URLs from a private Supabase bucket.",
      variant: "default",
    });
  };

  const whatsAppUrl = buildWhatsAppLink(
    candidate.phone,
    `Hi ${candidate.fullName}, reaching out from Right Advisors regarding the ${job?.title ?? "open"} opportunity.`,
  );

  return (
    <div className={cn("space-y-5", !compact && "mx-auto max-w-6xl")}>
      {/* Back breadcrumb for full-page route */}
      {!compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={job ? `/jobs/${job.id}` : "/dashboard"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand-navy"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {job ? `Back to ${job.title} board` : "Back to dashboard"}
          </Link>
          <span className="font-mono text-xs text-muted-foreground">
            /candidates/{candidate.id}
          </span>
        </div>
      ) : null}

      {/* Header card */}
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-navy text-base font-bold text-white shadow-sm">
                {getInitials(candidate.fullName)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900">
                    {candidate.fullName}
                  </h1>
                  {application ? (
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        STAGE_META[application.stage].badgeClass,
                      )}
                    >
                      {STAGE_META[application.stage].label}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-sm font-medium text-slate-600">
                  {candidate.currentRole} • {formatExperience(candidate.expMonths)} exp
                </p>
                {job ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Applied for <strong className="text-slate-700">{job.title}</strong>
                    {client ? ` (${client.name})` : ""}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
              <a
                href={`mailto:${candidate.email}?subject=${encodeURIComponent(
                  `Right Advisors — ${job?.title ?? "Application update"}`,
                )}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Mail className="h-3.5 w-3.5" />
                Email
              </a>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDownloadResume()}
              >
                <Download className="h-3.5 w-3.5" />
                Download CV
              </Button>
              {compact ? (
                <Link
                  href={`/candidates/${candidate.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-medium text-white hover:bg-brand-navy/90"
                >
                  Full page
                  <ExternalLink className="h-3 w-3" />
                </Link>
              ) : null}
            </div>
          </div>

          {/* Contact & commercial strip */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-border pt-4 text-xs sm:grid-cols-2 lg:grid-cols-5">
            <div className="flex items-center gap-2 text-slate-700">
              <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{candidate.phone}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{candidate.email}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{candidate.city}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Notice: {candidate.noticeDays} days</span>
            </div>
            <div className="flex items-center gap-2 font-medium text-slate-800">
              <Wallet className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Exp: {candidate.expectedCtc}</span>
            </div>
          </div>

          {/* Quick stage control & interview scheduler */}
          {application ? (
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Pipeline stage:
                  </span>
                  <select
                    value={application.stage}
                    onChange={(e) => handleStageChange(e.target.value as Stage)}
                    aria-label="Change candidate stage"
                    className="h-8 rounded-md border border-border bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-brand-navy focus:outline-none"
                  >
                    {ALL_STAGES.map((stage) => {
                      const allowed =
                        stage === application.stage ||
                        allowedTargets.includes(stage);
                      return (
                        <option key={stage} value={stage}>
                          {STAGE_META[stage].label}
                          {!allowed ? " (blocked)" : ""}
                        </option>
                      );
                    })}
                  </select>
                  <span className="text-[11px] text-muted-foreground">
                    Entered {formatShortDate(application.stageEnteredAt)} • v{application.version}
                  </span>
                  {application.interviewAt ? (
                    <Badge variant="warning" className="text-[11px]">
                      <CalendarClock className="mr-1 h-3 w-3" />
                      {formatDateTime(application.interviewAt)}
                    </Badge>
                  ) : null}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowSchedule((prev) => !prev)}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  {application.interviewAt ? "Reschedule" : "Schedule interview"}
                </Button>
              </div>

              {showSchedule ? (
                <form
                  onSubmit={(e) => void handleScheduleInterview(e)}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-slate-50 p-3 sm:grid-cols-4"
                >
                  <input
                    type="datetime-local"
                    required
                    value={interviewAtInput}
                    onChange={(e) => setInterviewAtInput(e.target.value)}
                    aria-label="Interview date and time"
                    className="h-8 rounded-md border border-input bg-white px-2 text-xs text-slate-800"
                  />
                  <select
                    value={interviewMode}
                    onChange={(e) =>
                      setInterviewMode(
                        e.target.value as "video" | "phone" | "onsite",
                      )
                    }
                    aria-label="Interview mode"
                    className="h-8 rounded-md border border-input bg-white px-2 text-xs text-slate-800"
                  >
                    <option value="video">Video call</option>
                    <option value="phone">Phone screen</option>
                    <option value="onsite">Onsite</option>
                  </select>
                  <input
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    placeholder="https://meet... (optional)"
                    aria-label="Meeting link"
                    className="h-8 rounded-md border border-input bg-white px-2 text-xs text-slate-800"
                  />
                  <Button type="submit" size="sm" variant="accent" disabled={scheduling}>
                    {scheduling ? "Saving..." : "Save slot"}
                  </Button>
                </form>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Main content split: Parsed Resume | Timeline & Notes */}
      <div
        className={cn(
          "grid grid-cols-1 gap-5",
          !compact && "lg:grid-cols-3",
        )}
      >
        {/* Parsed resume card */}
        <div className={cn(!compact && "lg:col-span-2")}>
          <Card>
            <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Parsed resume</CardTitle>
                  {parsedResume.confirmed ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Confirmed
                    </Badge>
                  ) : (
                    <Badge variant="warning">
                      <Sparkles className="h-3 w-3" />
                      AI-extracted — confirm
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-1 font-mono text-[11px]">
                  {parsedResume.fileName} • uploaded {formatShortDate(parsedResume.uploadedAt)}
                </CardDescription>
              </div>

              {!parsedResume.confirmed ? (
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => confirmCandidateResume(candidate.id)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirm details
                </Button>
              ) : null}
            </CardHeader>

            <CardContent className="space-y-5 p-5">
              {/* Summary */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Summary
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {parsedResume.summary}
                </p>
              </div>

              {/* Skills */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Skills
                </h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {parsedResume.skills.map((skill) => (
                    <Badge key={skill} variant="secondary" className="font-normal">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Experience */}
              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Briefcase className="h-3.5 w-3.5 text-brand-navy" />
                  Experience
                </h4>
                <div className="mt-2.5 space-y-3">
                  {parsedResume.experience.map((exp, idx) => (
                    <div
                      key={`${exp.company}-${idx}`}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {exp.role}
                        </p>
                        <span className="text-xs font-medium text-slate-500">
                          {exp.period}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-brand-teal">
                        {exp.company}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {exp.highlights}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Education & Languages */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <GraduationCap className="h-3.5 w-3.5 text-brand-navy" />
                    Education
                  </h4>
                  <div className="mt-2 space-y-2">
                    {parsedResume.education.map((edu, idx) => (
                      <div
                        key={`${edu.institution}-${idx}`}
                        className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                      >
                        <p className="text-sm font-semibold text-slate-900">
                          {edu.degree}
                        </p>
                        <p className="text-xs text-slate-600">
                          {edu.institution} • {edu.year}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <Languages className="h-3.5 w-3.5 text-brand-navy" />
                      Languages
                    </h4>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {parsedResume.languages.map((lang) => (
                        <Badge key={lang} variant="outline" className="font-normal">
                          {lang}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  {parsedResume.certifications.length > 0 ? (
                    <div>
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <BadgeCheck className="h-3.5 w-3.5 text-brand-teal" />
                        Certifications
                      </h4>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {parsedResume.certifications.map((cert) => (
                          <Badge key={cert} variant="accent">
                            {cert}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Timeline & Notes */}
        <div>
          <Card className="h-fit">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle>Timeline &amp; notes</CardTitle>
              <CardDescription>
                Private company notes and append-only stage history.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 p-5">
              {/* Add note box */}
              {application ? (
                <form onSubmit={handleAddNote} className="space-y-2">
                  <label
                    htmlFor={`note-box-${candidate.id}`}
                    className="sr-only"
                  >
                    Add a recruiter note
                  </label>
                  <textarea
                    id={`note-box-${candidate.id}`}
                    rows={3}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add a screening note, call summary, or follow-up reminder..."
                    className="w-full rounded-md border border-input bg-white px-3 py-2 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!noteText.trim()}
                    className="w-full"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Add note
                  </Button>
                </form>
              ) : null}

              {/* Chronological feed */}
              <div className="relative space-y-4 border-l-2 border-slate-200 pl-4 pt-1">
                {timelineItems.map((item) => (
                  <div key={item.id} className="relative">
                    <span
                      className={cn(
                        "absolute -left-[22px] top-1 flex h-3 w-3 items-center justify-center rounded-full ring-4 ring-white",
                        item.kind === "stage"
                          ? STAGE_META[item.toStage].barClass
                          : "bg-slate-400",
                      )}
                    />
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        {item.kind === "stage" ? (
                          <p className="text-xs font-semibold text-slate-900">
                            {item.fromStage
                              ? `${STAGE_META[item.fromStage].label} → ${STAGE_META[item.toStage].label}`
                              : `Added to ${STAGE_META[item.toStage].label}`}
                          </p>
                        ) : (
                          <p className="flex items-center gap-1 text-xs font-semibold text-slate-900">
                            <StickyNote className="h-3 w-3 text-slate-500" />
                            Note
                          </p>
                        )}
                        <span className="text-[10px] text-slate-500">
                          {formatDateTime(item.at)}
                        </span>
                      </div>
                      {item.text ? (
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {item.text}
                        </p>
                      ) : null}
                      <p className="mt-1 text-[10px] font-medium text-slate-500">
                        by {item.author}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
