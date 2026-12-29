"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Clock,
  Download,
  MapPin,
  Search,
  UserCheck,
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
import { insertAuditLogLive } from "@/lib/data/supabase/live-db";
import { buildCandidatesCsv } from "@/lib/rules/csv";
import { ALL_STAGES, STAGE_META } from "@/lib/rules/stages";
import { LIVE_TOKEN_KEY, useDemoStore } from "@/lib/store/demo-store";
import type { Stage } from "@/lib/types";
import { cn, formatExperience, getInitials } from "@/lib/utils";

export function CandidateDirectoryView() {
  const {
    db,
    isLiveSupabase,
    liveStatus,
    liveAgencyId,
    liveRecruiterName,
    pushToast,
  } = useDemoStore();
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [stageFilter, setStageFilter] = useState<Stage | "all">("all");
  const [maxNoticeDays, setMaxNoticeDays] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const city = cityFilter.trim().toLowerCase();
    const maxNotice = maxNoticeDays.trim() ? Number(maxNoticeDays) : null;

    return db.candidates
      .map((candidate) => {
        const application = db.applications.find(
          (a) => a.candidateId === candidate.id,
        );
        const job = application
          ? db.jobs.find((j) => j.id === application.jobId)
          : undefined;
        return { candidate, application, job };
      })
      .filter(({ candidate, application, job }) => {
        if (stageFilter !== "all" && application?.stage !== stageFilter) {
          return false;
        }
        if (city && !candidate.city.toLowerCase().includes(city)) {
          return false;
        }
        if (
          maxNotice !== null &&
          Number.isFinite(maxNotice) &&
          candidate.noticeDays > maxNotice
        ) {
          return false;
        }
        if (!q) return true;
        return (
          candidate.fullName.toLowerCase().includes(q) ||
          candidate.currentRole.toLowerCase().includes(q) ||
          candidate.city.toLowerCase().includes(q) ||
          candidate.skills.some((s) => s.toLowerCase().includes(q)) ||
          (job?.title.toLowerCase().includes(q) ?? false)
        );
      });
  }, [db.candidates, db.applications, db.jobs, query, cityFilter, stageFilter, maxNoticeDays]);

  const handleExportCsv = async () => {
    const csv = buildCandidatesCsv(
      rows.map(({ candidate, application, job }) => ({
        fullName: candidate.fullName,
        currentRole: candidate.currentRole,
        city: candidate.city,
        expMonths: candidate.expMonths,
        noticeDays: candidate.noticeDays,
        stage: application ? STAGE_META[application.stage].label : "—",
        jobTitle: job?.title ?? "—",
        skills: candidate.skills,
      })),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `candidates-export-${rows.length}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    if (isLiveSupabase && liveAgencyId) {
      const token =
        typeof window !== "undefined"
          ? window.localStorage.getItem(LIVE_TOKEN_KEY)
          : null;
      if (token) {
        try {
          await insertAuditLogLive(token, {
            agencyId: liveAgencyId,
            actorName: liveRecruiterName ?? "Recruiter",
            action: "candidate.export_csv",
            resourceType: "candidate_directory",
            resourceId: "filtered",
            metadata: { rowCount: rows.length },
          });
        } catch {
          // Do not block export if audit write fails transiently.
        }
      }
    }

    pushToast({
      title: "CSV exported",
      description: `${rows.length} candidate row(s) downloaded safely (formula-safe quoting, no private contact details).`,
      variant: "success",
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Recruiter talent directory
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Search candidates
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Filter tenant-scoped candidates by name, role, skills, city, notice period, or stage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="w-fit text-xs">
            <UserCheck className="mr-1 h-3.5 w-3.5" />
            {rows.length} match{rows.length === 1 ? "" : "es"}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rows.length === 0}
            onClick={() => void handleExportCsv()}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, skill, role, job..."
              className="pl-8"
              aria-label="Search candidates"
            />
          </div>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="City"
              className="pl-8"
              aria-label="Filter by city"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as Stage | "all")}
            aria-label="Filter by pipeline stage"
            className="h-9 rounded-md border border-input bg-white px-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">All stages</option>
            {ALL_STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_META[stage].label}
              </option>
            ))}
          </select>
          <div className="relative">
            <Clock className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="number"
              min={0}
              value={maxNoticeDays}
              onChange={(e) => setMaxNoticeDays(e.target.value)}
              placeholder="Max notice (days)"
              className="pl-8"
              aria-label="Maximum notice period in days"
            />
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <CardTitle>Matching candidates</CardTitle>
          <CardDescription>
            Click any profile to review parsed resume details, schedule an interview, or add notes.
          </CardDescription>
        </CardHeader>

        <CardContent className="divide-y divide-border p-0">
          {isLiveSupabase && liveStatus === "unauthenticated" ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Sign in at{" "}
              <Link href="/login" className="font-semibold text-brand-navy underline">
                /login
              </Link>{" "}
              to search live tenant-scoped candidates.
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No candidates match your current filters.
            </div>
          ) : (
            rows.map(({ candidate, application, job }) => (
              <Link
                key={candidate.id}
                href={`/candidates/${candidate.id}`}
                className="group flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/90 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-navy text-xs font-bold text-white">
                    {getInitials(candidate.fullName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-brand-navy">
                        {candidate.fullName}
                      </p>
                      {application ? (
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                            STAGE_META[application.stage].badgeClass,
                          )}
                        >
                          {STAGE_META[application.stage].label}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-600">
                      {candidate.currentRole} • {formatExperience(candidate.expMonths)} • {candidate.city} • Notice {candidate.noticeDays}d
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {candidate.skills.slice(0, 4).map((skill) => (
                        <Badge
                          key={skill}
                          variant="secondary"
                          className="text-[10px] font-normal"
                        >
                          {skill}
                        </Badge>
                      ))}
                      {job ? (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          • {job.title}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-white text-slate-500 transition-colors group-hover:border-brand-navy group-hover:bg-brand-navy group-hover:text-white">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
