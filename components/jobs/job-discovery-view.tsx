"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Loader2,
  MapPin,
  Search,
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
import { listOpenJobsRemote, type PublicOpenJob } from "@/lib/data/supabase";
import { useDemoStore } from "@/lib/store/demo-store";

export function JobDiscoveryView() {
  const {
    db,
    role,
    isLiveSupabase,
    liveStatus,
    portalSession,
    applyToJob,
    pushToast,
  } = useDemoStore();

  const [query, setQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [publicJobs, setPublicJobs] = useState<PublicOpenJob[] | null>(null);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);

  const activeCandidate =
    db.candidates.find((c) => c.id === portalSession.candidateId) ??
    db.candidates[0];

  const appliedJobIds = useMemo(() => {
    if (!activeCandidate) return new Set<string>();
    return new Set(
      db.applications
        .filter((a) => a.candidateId === activeCandidate.id)
        .map((a) => a.jobId),
    );
  }, [db.applications, activeCandidate]);

  useEffect(() => {
    if (!isLiveSupabase || liveStatus === "connected" || liveStatus === "loading") {
      return;
    }
    let cancelled = false;
    setLoadingPublic(true);
    listOpenJobsRemote({ limit: 50 })
      .then((rows) => {
        if (!cancelled) setPublicJobs(rows);
      })
      .catch(() => {
        if (!cancelled) setPublicJobs([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingPublic(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLiveSupabase, liveStatus]);

  const allJobs: PublicOpenJob[] = useMemo(() => {
    if (isLiveSupabase && liveStatus !== "connected") {
      return publicJobs ?? [];
    }
    return db.jobs
      .filter((j) => j.status === "open")
      .map((j) => {
        const client = db.clients.find((c) => c.id === j.clientId);
        return {
          id: j.id,
          title: j.title,
          category: j.category,
          location: j.location,
          openings: j.openings,
          compensation: j.compensation,
          summary: j.summary,
          clientName: client?.name ?? "Hiring Partner",
          createdAt: j.createdAt,
        };
      });
  }, [db.jobs, db.clients, isLiveSupabase, liveStatus, publicJobs]);

  const categories = useMemo(() => {
    const set = new Set(allJobs.map((j) => j.category).filter(Boolean));
    return ["all", ...Array.from(set).sort()];
  }, [allJobs]);

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const loc = locationFilter.trim().toLowerCase();
    return allJobs.filter((job) => {
      if (categoryFilter !== "all" && job.category !== categoryFilter) {
        return false;
      }
      if (loc && !job.location.toLowerCase().includes(loc)) {
        return false;
      }
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.summary.toLowerCase().includes(q) ||
        job.category.toLowerCase().includes(q) ||
        job.clientName.toLowerCase().includes(q)
      );
    });
  }, [allJobs, query, locationFilter, categoryFilter]);

  const handleApply = async (jobId: string) => {
    if (!activeCandidate) {
      pushToast({
        title: "Sign in to apply",
        description: "Open the Candidate Portal or sign in to submit your application.",
        variant: "warning",
      });
      return;
    }

    setApplyingJobId(jobId);
    const res = await applyToJob(jobId, activeCandidate.id);
    setApplyingJobId(null);
    if (!res.ok) {
      pushToast({
        title: "Could not apply",
        description: res.error ?? "Application failed.",
        variant: "error",
      });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Job discovery
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Open roles
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Search open mandates by role, skill, category, or location.
          </p>
        </div>
        <Badge variant="outline" className="w-fit text-xs">
          {filteredJobs.length} open role{filteredJobs.length === 1 ? "" : "s"}
        </Badge>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Role, summary, or client..."
              className="pl-8"
              aria-label="Search open jobs"
            />
          </div>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="Location (e.g. Germany, Pune)"
              className="pl-8"
              aria-label="Filter by location"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-9 rounded-md border border-input bg-white px-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "all" ? "All categories" : cat}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Listings */}
      {loadingPublic ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-brand-teal" />
            Loading open roles...
          </CardContent>
        </Card>
      ) : filteredJobs.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {isLiveSupabase && liveStatus !== "connected" && allJobs.length === 0
              ? "Public job search activates once migration 0004 (list_open_jobs RPC) is applied, or sign in to view live mandates."
              : "No open roles match your filters."}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredJobs.map((job) => {
            const alreadyApplied = appliedJobIds.has(job.id);
            const busy = applyingJobId === job.id;

            return (
              <Card key={job.id} className="flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="text-lg">{job.title}</CardTitle>
                      <CardDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-medium text-slate-700">
                          {job.clientName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {job.location}
                        </span>
                      </CardDescription>
                    </div>
                    <Badge variant="accent" className="shrink-0">
                      {job.openings} open
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <p className="text-xs leading-relaxed text-slate-600">
                      {job.summary || "Open role accepting applications."}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="secondary" className="font-normal">
                        <Briefcase className="mr-1 h-3 w-3" />
                        {job.category}
                      </Badge>
                      {job.compensation ? (
                        <span className="font-semibold text-slate-800">
                          {job.compensation}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    {role === "recruiter" ? (
                      <Link
                        href={`/jobs/${job.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand-navy hover:underline"
                      >
                        Open pipeline
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        Unique application guard active
                      </span>
                    )}

                    {alreadyApplied ? (
                      <Badge variant="success" className="px-3 py-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Applied
                      </Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="accent"
                        disabled={busy || (isLiveSupabase && liveStatus !== "connected")}
                        onClick={() => void handleApply(job.id)}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        {busy ? "Applying..." : "Apply now"}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
