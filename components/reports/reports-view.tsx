"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  TrendingUp,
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
import { Select } from "@/components/ui/select";
import { insertAuditLogLive } from "@/lib/data/supabase/live-db";
import {
  buildAnalyticsCsv,
  computeAverageDaysInStage,
  computeFunnelMetrics,
  computeJobFillProgress,
  computeRecruiterMetrics,
} from "@/lib/rules/analytics";
import { LIVE_TOKEN_KEY, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils";

export function ReportsView() {
  const { db, isLiveSupabase, liveAgencyId, liveRecruiterName, pushToast } =
    useDemoStore();
  const [selectedJobId, setSelectedJobId] = useState<string>("all");
  const [mountedNowIso, setMountedNowIso] = useState<string | null>(null);

  useEffect(() => {
    setMountedNowIso(new Date().toISOString());
  }, []);

  const scopedApplications = useMemo(() => {
    if (selectedJobId === "all") return db.applications;
    return db.applications.filter((a) => a.jobId === selectedJobId);
  }, [db.applications, selectedJobId]);

  const scopedJobs = useMemo(() => {
    if (selectedJobId === "all") return db.jobs;
    return db.jobs.filter((j) => j.id === selectedJobId);
  }, [db.jobs, selectedJobId]);

  const funnel = useMemo(
    () => computeFunnelMetrics(scopedApplications),
    [scopedApplications],
  );

  const stageDwell = useMemo(
    () =>
      mountedNowIso
        ? computeAverageDaysInStage(scopedApplications, mountedNowIso)
        : [],
    [scopedApplications, mountedNowIso],
  );

  const maxDwell = useMemo(
    () => stageDwell.reduce((max, item) => Math.max(max, item.avgDays), 0),
    [stageDwell],
  );

  const bottleneckStage = useMemo(() => {
    const active = stageDwell.filter((s) => s.count > 0);
    if (active.length === 0) return null;
    return active.reduce((best, item) =>
      item.avgDays > best.avgDays ? item : best,
    );
  }, [stageDwell]);

  const recruiterRows = useMemo(
    () => computeRecruiterMetrics(scopedJobs, db.recruiters, scopedApplications),
    [scopedJobs, db.recruiters, scopedApplications],
  );

  const jobRows = useMemo(
    () => computeJobFillProgress(scopedJobs, db.clients, scopedApplications),
    [scopedJobs, db.clients, scopedApplications],
  );

  const totalOpenings = useMemo(
    () => scopedJobs.reduce((sum, j) => sum + j.openings, 0),
    [scopedJobs],
  );
  const overallFillPct =
    totalOpenings > 0
      ? Math.min(100, Math.round((funnel.joinedCount / totalOpenings) * 100))
      : 0;

  const handleExportCsv = async () => {
    const csv = buildAnalyticsCsv(jobRows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hiring-analytics-${selectedJobId === "all" ? "all-mandates" : selectedJobId}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    if (isLiveSupabase && liveAgencyId) {
      const token =
        typeof window !== "undefined"
          ? window.localStorage.getItem(LIVE_TOKEN_KEY)
          : null;
      if (token) {
        await insertAuditLogLive(token, {
          agencyId: liveAgencyId,
          actorName: liveRecruiterName ?? "Recruiter",
          action: "analytics.export_csv",
          resourceType: "report",
          resourceId: selectedJobId,
          metadata: { rowCount: jobRows.length },
        }).catch(() => {
          pushToast({
            title: "Audit log warning",
            description:
              "CSV exported, but analytics.export_csv could not be recorded in audit_logs.",
            variant: "warning",
          });
        });
      }
    }

    pushToast({
      title: "Analytics CSV exported",
      description: `Downloaded ${jobRows.length} mandate summary row(s).`,
      variant: "success",
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header banner */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-navy via-brand-royal to-brand-sky p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-100">
              <BarChart3 className="h-3.5 w-3.5 text-emerald-300" />
              Recruiter reports &amp; analytics
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Hiring funnel &amp; mandate health
            </h1>
            <p className="mt-1 text-sm text-blue-100">
              Track conversion rates, stage bottlenecks, recruiter workload, and fill progress.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              aria-label="Filter report by mandate"
              className="h-8 max-w-[240px] rounded-lg border-0 bg-white px-3 text-xs font-semibold text-slate-800 shadow-sm focus-within:ring-white/60"
            >
              <option value="all">All mandates ({db.jobs.length})</option>
              {db.jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleExportCsv()}
              className="border-white/30 bg-white/15 text-white hover:bg-white/25 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        </div>
      </section>

      {/* Top KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Applications</span>
              <Users className="h-4 w-4 text-brand-sky" />
            </div>
            <p className="font-tabular mt-1.5 text-2xl font-extrabold text-slate-900">
              {funnel.totalApplications}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {funnel.activePipelineCount} currently active
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Interviews Scheduled</span>
              <CalendarClock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="font-tabular mt-1.5 text-2xl font-extrabold text-slate-900">
              {funnel.interviewsCount}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Active interviews &amp; booked slots
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Offer → Join Rate</span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="font-tabular mt-1.5 text-2xl font-extrabold text-emerald-700">
              {funnel.offerToJoinPct}%
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {funnel.joinedCount} joined of {funnel.offersCount} offer(s) reached
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Openings Filled</span>
              <CheckCircle2 className="h-4 w-4 text-brand-teal" />
            </div>
            <p className="font-tabular mt-1.5 text-2xl font-extrabold text-brand-navy">
              {funnel.joinedCount}/{totalOpenings}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {overallFillPct}% filled across {scopedJobs.length} mandate{scopedJobs.length === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Funnel conversions + Stage dwell time */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Pipeline funnel &amp; conversion</CardTitle>
                <CardDescription>
                  Cumulative stage reach and step-to-step conversion rate (infers prior active stages when history is incomplete).
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <Badge variant="destructive">Rejected: {funnel.rejectedCount}</Badge>
                <Badge variant="secondary">Withdrawn: {funnel.withdrawnCount}</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            {funnel.stages.map((stage) => {
              const barPct =
                funnel.totalApplications > 0
                  ? Math.round((stage.reachedCount / funnel.totalApplications) * 100)
                  : 0;
              return (
                <div key={stage.stage} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      {stage.label}
                    </span>
                    <div className="font-tabular flex items-center gap-3 text-[11px] text-slate-600">
                      <span>
                        Now: <strong className="text-slate-900">{stage.currentCount}</strong>
                      </span>
                      <span>
                        Reached: <strong className="text-brand-navy">{stage.reachedCount}</strong>
                      </span>
                      {stage.stepConversionPct !== null ? (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-brand-navy">
                          {stage.stepConversionPct}% conv
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        stage.stage === "joined"
                          ? "bg-emerald-600"
                          : stage.stage === "offer"
                            ? "bg-brand-teal"
                            : "bg-brand-sky",
                      )}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-border pb-4">
            <CardTitle>Average days in stage</CardTitle>
            <CardDescription>
              {bottleneckStage
                ? `Longest dwell: ${bottleneckStage.label} (${bottleneckStage.avgDays}d avg).`
                : "No active candidates currently waiting in stage."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            {stageDwell.length === 0 ? (
              <p className="text-xs text-muted-foreground">Calculating dwell times…</p>
            ) : (
              stageDwell.map((item) => {
                const widthPct =
                  maxDwell > 0 ? Math.round((item.avgDays / maxDwell) * 100) : 0;
                const isBottleneck =
                  bottleneckStage !== null &&
                  bottleneckStage.stage === item.stage &&
                  item.count > 0;
                return (
                  <div key={item.stage} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                        <Clock
                          className={cn(
                            "h-3.5 w-3.5",
                            isBottleneck ? "text-amber-600" : "text-slate-400",
                          )}
                        />
                        {item.label}
                        {isBottleneck ? (
                          <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                            Bottleneck
                          </Badge>
                        ) : null}
                      </span>
                      <span className="font-tabular text-[11px] font-semibold text-slate-700">
                        {item.avgDays}d ({item.count})
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          isBottleneck ? "bg-amber-500" : "bg-brand-navy/70",
                        )}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recruiter workload & performance */}
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <CardTitle>Recruiter performance ({recruiterRows.length})</CardTitle>
          <CardDescription>
            Workload and placement metrics scoped to the selected mandates.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Recruiter</th>
                <th className="px-4 py-3 text-right">Mandates</th>
                <th className="px-4 py-3 text-right">Active</th>
                <th className="px-4 py-3 text-right">Interviews</th>
                <th className="px-4 py-3 text-right">Joined</th>
                <th className="px-5 py-3 text-right">Fill Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {recruiterRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-6 text-center text-muted-foreground"
                  >
                    No recruiter data available.
                  </td>
                </tr>
              ) : (
                recruiterRows.map((row) => (
                  <tr key={row.recruiterId} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-navy text-[11px] font-bold text-white">
                          {row.initials}
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900">
                            {row.fullName}
                          </p>
                          <p className="text-[11px] capitalize text-muted-foreground">
                            {row.role}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="font-tabular px-4 py-3 text-right text-slate-700">
                      {row.openJobs}/{row.totalJobs} open
                    </td>
                    <td className="font-tabular px-4 py-3 text-right font-medium text-slate-800">
                      {row.activePipeline}
                    </td>
                    <td className="font-tabular px-4 py-3 text-right text-slate-700">
                      {row.interviews}
                    </td>
                    <td className="font-tabular px-4 py-3 text-right font-semibold text-emerald-700">
                      {row.joined}/{row.totalOpenings}
                    </td>
                    <td className="font-tabular px-5 py-3 text-right">
                      <Badge
                        variant={row.fillRatePct >= 50 ? "success" : "secondary"}
                      >
                        {row.fillRatePct}%
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Mandate fill progress table */}
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <CardTitle>Mandate fill progress ({jobRows.length})</CardTitle>
          <CardDescription>
            Click any mandate to open its live Kanban pipeline board.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Mandate</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Active</th>
                <th className="px-4 py-3 text-right">Filled</th>
                <th className="px-5 py-3">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {jobRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-6 text-center text-muted-foreground"
                  >
                    No mandates match this filter.
                  </td>
                </tr>
              ) : (
                jobRows.map((row) => (
                  <tr key={row.jobId} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <Link
                        href={`/jobs/${row.jobId}`}
                        className="inline-flex items-center gap-1 font-semibold text-brand-navy hover:text-brand-sky hover:underline"
                      >
                        {row.title}
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                      <p className="text-[11px] text-muted-foreground">
                        {row.clientName}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          row.status === "open"
                            ? "success"
                            : row.status === "on_hold"
                              ? "warning"
                              : "secondary"
                        }
                        className="capitalize text-[10px]"
                      >
                        {row.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="font-tabular px-4 py-3 text-right font-medium text-slate-800">
                      {row.activeCandidates}
                    </td>
                    <td className="font-tabular px-4 py-3 text-right font-semibold text-slate-900">
                      {row.joined}/{row.openings}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              row.fillPct === 100
                                ? "bg-emerald-600"
                                : "bg-brand-sky",
                            )}
                            style={{ width: `${row.fillPct}%` }}
                          />
                        </div>
                        <span className="font-tabular text-[11px] font-semibold text-slate-700">
                          {row.fillPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
