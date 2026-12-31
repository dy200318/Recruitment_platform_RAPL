"use client";

import { useEffect, useMemo, useState } from "react";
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
  fetchDashboardPageLive,
  type DashboardRpcPage,
} from "@/lib/data/supabase/live-db";
import { ensureFreshAccessToken } from "@/lib/data/supabase/auth";
import {
  computeJobHealthMetrics,
  paginateItems,
  pickPrimarySearchKeyword,
} from "@/lib/rules/job-insights";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn, formatShortDate, hasUploadedResume } from "@/lib/utils";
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
  const [rpcPage, setRpcPage] = useState<DashboardRpcPage | null>(null);
  const [rpcLoading, setRpcLoading] = useState(false);

  useEffect(() => {
    if (!isLiveSupabase || liveStatus !== "connected") {
      setRpcPage(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void ensureFreshAccessToken().then((token) => {
        if (cancelled || !token) return;
        setRpcLoading(true);
        fetchDashboardPageLive(token, {
          limit: PAGE_SIZE,
          offset: (page - 1) * PAGE_SIZE,
          query: query.trim() || undefined,
        })
          .then((res) => {
            if (!cancelled) setRpcPage(res);
          })
          .catch(() => {
            if (!cancelled) setRpcPage(null);
          })
          .finally(() => {
            if (!cancelled) setRpcLoading(false);
          });
      });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLiveSupabase, liveStatus, page, query, db.jobs.length, db.applications.length]);

  const canAddJob = !isLiveSupabase || liveStatus === "connected";
  const firstName = isLiveSupabase
    ? (liveRecruiterName?.split(/\s+/)[0] ?? "Recruiter")
    : "Asha";

  const unconfirmedResumesCount = useMemo(
    () =>
      db.candidates.filter(
        (c) => !c.parsedResume.confirmed && hasUploadedResume(c.parsedResume),
      ).length,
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

  const localPaginated = useMemo(
    () => paginateItems(filteredJobRows, page, PAGE_SIZE),
    [filteredJobRows, page],
  );

  const useServerRpc = Boolean(isLiveSupabase && liveStatus === "connected" && rpcPage);
  const displayTotalJobs = useServerRpc ? rpcPage!.totalJobs : filteredJobRows.length;
  const displayTotalPages = useServerRpc
    ? Math.max(1, Math.ceil(rpcPage!.totalJobs / PAGE_SIZE))
    : localPaginated.totalPages;
  const displaySafePage = useServerRpc
    ? Math.min(Math.max(1, page), displayTotalPages)
    : localPaginated.page;

  const displayCards = useMemo(() => {
    if (useServerRpc && rpcPage) {
      return rpcPage.items.map((item) => {
        const matchedRow = dashboard.jobRows.find((r) => r.job.id === item.id);
        const searchKeyword = pickPrimarySearchKeyword(item.title);
        const diagnostic =
          item.status === "closed"
            ? {
                severity: "error" as const,
                headline: "This job mandate is closed",
                detail:
                  "Reopen this mandate only if hiring resumes; archived candidates stay available in Search Candidates.",
              }
            : item.status === "on_hold"
              ? {
                  severity: "warning" as const,
                  headline: "This job is currently paused",
                  detail:
                    "New applications are slowed while on hold. Move back to open once client headcount is confirmed.",
                }
              : item.responsesCount === 0
                ? {
                    severity: "warning" as const,
                    headline: "This job received 0 responses yet",
                    detail:
                      item.matchedDbCount > 0
                        ? `${item.matchedDbCount} matching candidate(s) are already in your database — click the Candidates bucket to reach out.`
                        : "Try broadening the location/compensation band or sharing the /jobs link with candidates.",
                  }
                : null;

        return {
          id: item.id,
          title: item.title,
          status: item.status,
          clientName: item.clientName,
          location: item.location,
          recruiterName: item.recruiterName,
          category: item.category,
          openings: item.openings,
          compensation: item.compensation,
          createdAt: item.createdAt,
          health: {
            responsesCount: item.responsesCount,
            hotLeadsCount: item.hotLeadsCount,
            matchedDbCount: item.matchedDbCount,
            searchKeyword,
            diagnostic,
          },
          stageCounts: matchedRow?.stageCounts ?? null,
          totalApplications: matchedRow?.totalApplications ?? item.responsesCount,
        };
      });
    }

    return localPaginated.pageItems.map(
      ({ job, client, recruiter, totalApplications, stageCounts }) => ({
        id: job.id,
        title: job.title,
        status: job.status,
        clientName: client.name,
        location: job.location,
        recruiterName: recruiter.fullName,
        category: job.category,
        openings: job.openings,
        compensation: job.compensation,
        createdAt: job.createdAt,
        health: computeJobHealthMetrics(job, db.applications, db.candidates),
        stageCounts,
        totalApplications,
      }),
    );
  }, [useServerRpc, rpcPage, dashboard.jobRows, localPaginated.pageItems, db.applications, db.candidates]);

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
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  <span>Mandates ({displayTotalJobs})</span>
                  {useServerRpc ? (
                    <Badge variant="success" className="text-[10px]">
                      SQL paginated
                    </Badge>
                  ) : null}
                  {rpcLoading ? (
                    <span className="text-[11px] font-normal text-muted-foreground">
                      Updating...
                    </span>
                  ) : null}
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
          ) : displayCards.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                {query.trim()
                  ? `No mandates match "${query}".`
                  : "No open jobs yet. Click Post new job above to create your first mandate."}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {displayCards.map((card, idx) => {
                const { health } = card;
                const showDiagnosticDetail = expandedDiagnosticId === card.id;

                return (
                  <div key={card.id} className="space-y-4">
                    {/* WorkIndia-style 3-bucket diagnostic job card */}
                    <article className="surface-card animate-fade-up overflow-hidden rounded-2xl border border-border/90 bg-white transition-all duration-200 hover:-translate-y-[1px] hover:border-slate-300/90 hover:surface-card-hover">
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
                                  cur === card.id ? null : card.id,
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
                                href={`/jobs/${card.id}`}
                                className="text-base font-bold text-brand-navy hover:underline"
                              >
                                {card.title}
                              </Link>
                              <Badge
                                variant={
                                  card.status === "open"
                                    ? "success"
                                    : card.status === "on_hold"
                                      ? "warning"
                                      : "destructive"
                                }
                                className="capitalize"
                              >
                                {card.status.replace("_", " ")}
                              </Badge>
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-700">
                              {card.clientName} •{" "}
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin className="inline h-3 w-3 text-slate-400" />
                                {card.location}
                              </span>{" "}
                              • Owner: {card.recruiterName}
                            </p>
                            <p className="font-tabular mt-0.5 text-[11px] text-muted-foreground">
                              {card.category} · {card.openings} opening
                              {card.openings === 1 ? "" : "s"} ·{" "}
                              {card.compensation || "Compensation TBD"}
                            </p>
                          </div>

                          <Link
                            href={`/jobs/${card.id}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-brand-navy hover:bg-blue-50"
                          >
                            Open board
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>

                        {/* 3 Clickable Lead-Bucket Tiles */}
                        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <Link
                            href={`/jobs/${card.id}`}
                            className="group flex items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-gradient-to-b from-white to-blue-50/35 px-3.5 py-2.5 transition-all duration-150 hover:-translate-y-[1px] hover:border-brand-navy/60 hover:bg-blue-50/70 hover:shadow-sm"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100/90 text-brand-navy ring-1 ring-inset ring-blue-200/70">
                                <MessageSquare className="h-4 w-4" />
                              </span>
                              <div className="leading-tight">
                                <p className="font-tabular text-sm font-bold tracking-[-0.01em] text-brand-navy">
                                  {health.responsesCount} Response
                                  {health.responsesCount === 1 ? "" : "s"}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  From candidates
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand-navy" />
                          </Link>

                          <Link
                            href={`/jobs/${card.id}?view=hot`}
                            className="group flex items-center justify-between gap-2 rounded-xl border border-amber-200/90 bg-gradient-to-b from-amber-50/50 to-amber-50/90 px-3.5 py-2.5 transition-all duration-150 hover:-translate-y-[1px] hover:border-amber-400/90 hover:shadow-sm"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 ring-1 ring-inset ring-amber-200/80">
                                <Flame className="h-4 w-4" />
                              </span>
                              <div className="leading-tight">
                                <p className="font-tabular text-sm font-bold tracking-[-0.01em] text-amber-800">
                                  {health.hotLeadsCount} Hot Lead
                                  {health.hotLeadsCount === 1 ? "" : "s"}
                                </p>
                                <p className="text-[11px] text-amber-900/70">
                                  Screened &amp; active
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="h-4 w-4 text-amber-500 transition-transform duration-150 group-hover:translate-x-0.5" />
                          </Link>

                          <Link
                            href={
                              health.searchKeyword
                                ? `/candidates?q=${encodeURIComponent(health.searchKeyword)}`
                                : "/candidates"
                            }
                            className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/90 px-3.5 py-2.5 transition-all duration-150 hover:-translate-y-[1px] hover:border-brand-navy/50 hover:bg-blue-50/40 hover:shadow-sm"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-brand-navy ring-1 ring-inset ring-slate-200/80">
                                <Lock className="h-3.5 w-3.5" />
                              </span>
                              <div className="leading-tight">
                                <p className="font-tabular flex items-center gap-1.5 text-sm font-bold tracking-[-0.01em] text-brand-navy">
                                  <span>
                                    {health.matchedDbCount} Candidate
                                    {health.matchedDbCount === 1 ? "" : "s"}
                                  </span>
                                  {health.matchedDbCount > 0 ? (
                                    <span
                                      className="h-2 w-2 rounded-full bg-rose-500 ring-2 ring-rose-100"
                                      aria-label="New matches available"
                                    />
                                  ) : null}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Available in DB
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand-navy" />
                          </Link>
                        </div>

                        {/* Compact stacked stage bar & posted date footer */}
                        <div className="mt-4 border-t border-slate-100 pt-3">
                          {card.stageCounts ? (
                            <StageSummaryBar
                              counts={card.stageCounts}
                              total={card.totalApplications}
                            />
                          ) : null}
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span>
                              Posted on {formatShortDate(card.createdAt)}
                            </span>
                            <Link
                              href={`/jobs/${card.id}`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-navy px-3.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(43,63,150,0.28),inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:bg-brand-royal active:scale-[0.98]"
                            >
                              Manage pipeline
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>

                    {/* Inline contextual nudge card between job cards */}
                    {idx === 0 && unconfirmedResumesCount > 0 ? (
                      <Link
                        href="/candidates"
                        className="group surface-card flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200/90 bg-gradient-to-r from-white via-blue-50/40 to-white px-4 py-3 text-xs transition-all duration-150 hover:-translate-y-[1px] hover:border-brand-navy/40 hover:surface-card-hover"
                      >
                        <span className="font-tabular inline-flex items-center gap-2 font-semibold text-brand-navy">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-100 text-amber-600 ring-1 ring-inset ring-amber-200/70">
                            <Sparkles className="h-3.5 w-3.5" />
                          </span>
                          {unconfirmedResumesCount} parsed resume
                          {unconfirmedResumesCount === 1 ? "" : "s"} awaiting
                          human confirmation
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                            Action
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-brand-navy">
                          Review now
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </Link>
                    ) : null}
                  </div>
                );
              })}

              <Pagination
                page={displaySafePage}
                totalPages={displayTotalPages}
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
