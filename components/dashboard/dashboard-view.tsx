"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useDemoStore } from "@/lib/store/demo-store";
import { AddJobModal } from "./add-job-modal";
import { StatCard } from "./stat-card";
import { StageSummaryBar } from "./stage-summary-bar";
import { TodayList } from "./today-list";

export function DashboardView() {
  const {
    dashboard,
    db,
    isLiveSupabase,
    liveStatus,
    liveRecruiterName,
  } = useDemoStore();
  const [query, setQuery] = useState("");
  const [showAddJob, setShowAddJob] = useState(false);

  const canAddJob = !isLiveSupabase || liveStatus === "connected";
  const firstName = isLiveSupabase
    ? (liveRecruiterName?.split(/\s+/)[0] ?? "Recruiter")
    : "Asha";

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

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Recruiter workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Good morning, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track open mandates, stage conversions, interviews, and pending client
            shortlists at a glance.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge variant="outline" className="whitespace-nowrap py-1 text-xs">
            {db.clients.length} clients • {db.candidates.length} candidates
          </Badge>
          {canAddJob ? (
            <Button
              variant="accent"
              size="sm"
              onClick={() => setShowAddJob(true)}
              className="h-9 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add job
            </Button>
          ) : null}
          {db.jobs[0] ? (
            <Link
              href={`/jobs/${db.jobs[0].id}`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-brand-navy px-4 text-xs font-medium text-white shadow-sm transition-colors hover:bg-brand-navy/90"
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

      {/* Main split grid: Jobs summary + Today list */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card>
            <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Active mandates &amp; stage summary</CardTitle>
                <CardDescription className="mt-1">
                  Click any mandate to open its drag-and-drop pipeline board.
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter jobs, clients, locations..."
                  className="pl-8"
                  aria-label="Filter mandates"
                />
              </div>
            </CardHeader>

            <CardContent className="divide-y divide-border p-0">
              {isLiveSupabase && liveStatus === "unauthenticated" ? (
                <div className="space-y-2 p-8 text-center">
                  <p className="text-sm font-medium text-slate-800">
                    Sign in to load your live mandates from Supabase
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Live jobs, candidates, and shortlists are protected by Row-Level Security.
                  </p>
                  <Link
                    href="/login"
                    className="mt-2 inline-flex h-9 items-center rounded-md bg-brand-navy px-4 text-xs font-medium text-white hover:bg-brand-navy/90"
                  >
                    Sign in →
                  </Link>
                </div>
              ) : filteredJobRows.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  {query.trim()
                    ? `No mandates match "${query}".`
                    : "No open jobs yet. Click Add job above to create your first mandate."}
                </div>
              ) : (
                filteredJobRows.map(
                  ({ job, client, recruiter, totalApplications, stageCounts }) => (
                    <Link
                      key={job.id}
                      href={`/jobs/${job.id}`}
                      className="group block p-5 transition-colors hover:bg-slate-50/90"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-slate-900 group-hover:text-brand-navy">
                              {job.title}
                            </h3>
                            <Badge variant="accent" className="text-[11px]">
                              {job.openings} openings
                            </Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="font-medium text-slate-700">
                              {client.name}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {job.location}
                            </span>
                            <span>Owner: {recruiter.fullName}</span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <div className="text-right">
                            <p className="text-lg font-bold leading-none text-slate-900">
                              {totalApplications}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              candidates
                            </p>
                          </div>
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-white text-slate-500 transition-colors group-hover:border-brand-navy group-hover:bg-brand-navy group-hover:text-white">
                            <ArrowUpRight className="h-4 w-4" />
                          </span>
                        </div>
                      </div>

                      <div className="mt-4">
                        <StageSummaryBar
                          counts={stageCounts}
                          total={totalApplications}
                        />
                      </div>
                    </Link>
                  ),
                )
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <TodayList
            upcomingInterviews={dashboard.upcomingInterviews}
            pendingShortlists={dashboard.pendingShortlists}
          />
        </div>
      </div>

      {showAddJob ? (
        <AddJobModal onClose={() => setShowAddJob(false)} />
      ) : null}
    </div>
  );
}
