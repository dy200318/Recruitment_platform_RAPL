"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Flame,
  Lock,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Users,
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
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import {
  computeJobHealthMetrics,
  paginateItems,
} from "@/lib/rules/job-insights";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn, formatShortDate } from "@/lib/utils";
import { AddJobModal } from "./add-job-modal";
import { StatCard } from "./stat-card";
import { StageSummaryBar } from "./stage-summary-bar";
import { TodayList } from "./today-list";

const PAGE_SIZE = 5;

export function DashboardView() {
  const { dashboard, db, isLiveSupabase, liveStatus, liveRecruiterName } =
    useDemoStore();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [expandedDiagnosticId, setExpandedDiagnosticId] = useState<string | null>(
    null,
  );
  const [showAddJob, setShowAddJob] = useState(false);

  const canAddJob = !isLiveSupabase || liveStatus === "connected";
  const firstName = isLiveSupabase
    ? (liveRecruiterName?.split(/\s+/)[0] ?? "Recruiter")
    : "Asha";

  const unconfirmedResumesCount = useMemo(
    () => db.candidates.filter((c) => !c.parsedResume.confirmed).length,
    [db.candidates],
  );

  const filteredJobRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dashboard.jobRows;
    return dashboard.jobRows.filter(
      ({ job, client, recruiter }) =>
        job.title.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        job.category.toLowerCase().includes(q) ||
        client.name.toLowerCase().includes(q) ||
        recruiter.fullName.toLowerCase().includes(q),
    );
  }, [dashboard.jobRows, query]);

  const { pageItems, page: safePage, totalPages } = useMemo(
    () => paginateItems(filteredJobRows, page, PAGE_SIZE),
    [filteredJobRows, page],
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Recruiter workspace
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Good morning, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track mandate health, hot leads, matching talent, interviews, and
            pending client shortlists in one view.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge variant="outline" className="whitespace-nowrap py-1 text-xs">
            {db.clients.length} clients • {db.candidates.length} candidates
          </Badge>
          {canAddJob ? (
            <Button
              variant="default"
              size="sm"
              onClick={() => setShowAddJob(true)}
              className="h-9 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Post new job
            </Button>
          ) : null}
          {db.jobs[0] ? (
            <Link
              href={`/jobs/${db.jobs[0].id}`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-white px-4 text-xs font-semibold text-brand-navy shadow-sm transition-colors hover:bg-blue-50"
            >
              Open board
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open jobs"
          value={dashboard.openJobsCount}
          hint="Active client mandates"
          icon={Briefcase}
          tone="navy"
        />
        <StatCard
          label="Candidates in pipeline"
          value={dashboard.candidatesInPipeline}
          hint={`Across ${db.applications.length} total applications`}
          icon={Users}
          tone="teal"
        />
        <StatCard
          label="Interviews this week"
          value={dashboard.interviewsThisWeek}
          hint="Scheduled across active mandates"
          icon={CalendarClock}
          tone="amber"
        />
        <StatCard
          label="Joinings this month"
          value={dashboard.joiningsThisMonth}
          hint="Confirmed offers joined"
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {/* Main split grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {/* Search strip */}
          <Card>
            <CardHeader className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Active mandates ({filteredJobRows.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Click any lead bucket to jump straight into filtered candidates.
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter jobs, clients, locations..."
                  className="pl-8"
                  aria-label="Filter mandates"
                />
              </div>
            </CardHeader>
          </Card>

          {isLiveSupabase && liveStatus === "unauthenticated" ? (
            <Card>
              <CardContent className="space-y-2 p-8 text-center">
                <p className="text-sm font-medium text-slate-800">
                  Sign in to load your live mandates from Supabase
                </p>
                <p className="text-xs text-muted-foreground">
                  Live jobs, candidates, and shortlists are protected by
                  Row-Level Security.
                </p>
                <Link
                  href="/login"
                  className="mt-2 inline-flex h-9 items-center rounded-md bg-brand-navy px-4 text-xs font-medium text-white hover:bg-brand-royal"
                >
                  Sign in →
                </Link>
              </CardContent>
            </Card>
          ) : pageItems.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                {query.trim()
                  ? `No mandates match "${query}".`
                  : "No open jobs yet. Click Post new job above to create your first mandate."}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {pageItems.map(
                (
                  { job, client, recruiter, totalApplications, stageCounts },
                  idx,
                ) => {
                  const health = computeJobHealthMetrics(
                    job,
                    db.applications,
                    db.candidates,
                  );
                  const showDiagnosticDetail = expandedDiagnosticId === job.id;

                  return (
                    <div key={job.id} className="space-y-4">
                      {/* WorkIndia-style 3-bucket diagnostic job card */}
                      <article className="overflow-hidden rounded-xl border border-border bg-white shadow-sm transition-shadow hover:shadow-md">
                        {/* Inline health diagnostic strip */}
                        {health.diagnostic ? (
                          <div
                            className={cn(
                              "border-b px-4 py-2 text-xs",
                              health.diagnostic.severity === "error"
                                ? "border-rose-200 bg-rose-50 text-rose-900"
                                : "border-amber-200 bg-amber-50 text-amber-900",
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                {health.diagnostic.severity === "error" ? (
                                  <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                                ) : (
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                )}
                                {health.diagnostic.headline}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDiagnosticId((cur) =>
                                    cur === job.id ? null : job.id,
                                  )
                                }
                                className="font-semibold text-brand-navy hover:underline"
                              >
                                {showDiagnosticDetail ? "Hide" : "See Why →"}
                              </button>
                            </div>
                            {showDiagnosticDetail ? (
                              <p className="mt-1 text-[11px] opacity-90">
                                {health.diagnostic.detail}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="p-4 sm:p-5">
                          {/* Title + Status + Quick Link */}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/jobs/${job.id}`}
                                  className="text-base font-bold text-brand-navy hover:underline"
                                >
                                  {job.title}
                                </Link>
                                <Badge
                                  variant={
                                    job.status === "open"
                                      ? "success"
                                      : job.status === "on_hold"
                                        ? "warning"
                                        : "destructive"
                                  }
                                  className="capitalize"
                                >
                                  {job.status.replace("_", " ")}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs font-medium text-slate-700">
                                {client.name} •{" "}
                                <span className="inline-flex items-center gap-0.5">
                                  <MapPin className="inline h-3 w-3 text-slate-400" />
                                  {job.location}
                                </span>{" "}
                                • Owner: {recruiter.fullName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {job.category} | {job.openings} openings |{" "}
                                {job.compensation || "Compensation TBD"}
                              </p>
                            </div>

                            <Link
                              href={`/jobs/${job.id}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-brand-navy hover:bg-blue-50"
                            >
                              Open board
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>

                          {/* 3 Clickable Lead-Bucket Tiles */}
                          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            <Link
                              href={`/jobs/${job.id}`}
                              className="group flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-3.5 py-2.5 transition-colors hover:border-brand-navy hover:bg-blue-50/60"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-brand-navy">
                                  <MessageSquare className="h-4 w-4" />
                                </span>
                                <div className="leading-tight">
                                  <p className="text-sm font-bold text-brand-navy">
                                    {health.responsesCount} Response
                                    {health.responsesCount === 1 ? "" : "s"}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    From candidates
                                  </p>
                                </div>
                              </div>
                              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-navy" />
                            </Link>

                            <Link
                              href={`/jobs/${job.id}?view=hot`}
                              className="group flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 transition-colors hover:border-amber-400 hover:bg-amber-50"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                                  <Flame className="h-4 w-4" />
                                </span>
                                <div className="leading-tight">
                                  <p className="text-sm font-bold text-amber-700">
                                    {health.hotLeadsCount} Hot Lead
                                    {health.hotLeadsCount === 1 ? "" : "s"}
                                  </p>
                                  <p className="text-[11px] text-amber-900/70">
                                    Screened &amp; active
                                  </p>
                                </div>
                              </div>
                              <ArrowRight className="h-4 w-4 text-amber-500 transition-transform group-hover:translate-x-0.5" />
                            </Link>

                            <Link
                              href={
                                health.searchKeyword
                                  ? `/candidates?q=${encodeURIComponent(health.searchKeyword)}`
                                  : "/candidates"
                              }
                              className="group flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 transition-colors hover:border-brand-navy hover:bg-blue-50/50"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-brand-navy">
                                  <Lock className="h-3.5 w-3.5" />
                                </span>
                                <div className="leading-tight">
                                  <p className="flex items-center gap-1.5 text-sm font-bold text-brand-navy">
                                    <span>
                                      {health.matchedDbCount} Candidate
                                      {health.matchedDbCount === 1 ? "" : "s"}
                                    </span>
                                    {health.matchedDbCount > 0 ? (
                                      <span
                                        className="h-2 w-2 rounded-full bg-rose-500"
                                        aria-label="New matches available"
                                      />
                                    ) : null}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    Available in DB
                                  </p>
                                </div>
                              </div>
                              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-navy" />
                            </Link>
                          </div>

                          {/* Compact stacked stage bar & posted date footer */}
                          <div className="mt-4 border-t border-slate-100 pt-3">
                            <StageSummaryBar
                              counts={stageCounts}
                              total={totalApplications}
                            />
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                              <span>
                                Posted on {formatShortDate(job.createdAt)}
                              </span>
                              <Link
                                href={`/jobs/${job.id}`}
                                className="inline-flex h-7 items-center rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-royal"
                              >
                                Manage pipeline
                              </Link>
                            </div>
                          </div>
                        </div>
                      </article>

                      {/* Inline contextual nudge card between job cards */}
                      {idx === 0 && unconfirmedResumesCount > 0 ? (
                        <Link
                          href="/candidates"
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-white px-4 py-3 text-xs shadow-sm transition-colors hover:bg-blue-50/50"
                        >
                          <span className="inline-flex items-center gap-2 font-semibold text-brand-navy">
                            <Sparkles className="h-4 w-4 text-amber-500" />
                            {unconfirmedResumesCount} parsed resume
                            {unconfirmedResumesCount === 1 ? "" : "s"} awaiting
                            human confirmation
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                              Action
                            </span>
                          </span>
                          <span className="font-bold text-brand-navy">
                            Review now ▶
                          </span>
                        </Link>
                      ) : null}
                    </div>
                  );
                },
              )}

              <Pagination
                page={safePage}
                totalPages={totalPages}
                onPageChange={(next) => {
                  setPage(next);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            </div>
          )}
        </div>

        <div>
          <TodayList
            upcomingInterviews={dashboard.upcomingInterviews}
            pendingShortlists={dashboard.pendingShortlists}
          />
        </div>
      </div>

      {showAddJob ? <AddJobModal onClose={() => setShowAddJob(false)} /> : null}
    </div>
  );
}
