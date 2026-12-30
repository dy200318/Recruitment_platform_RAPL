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
import { Pagination } from "@/components/ui/pagination";
import { listOpenJobsRemote, type PublicOpenJob } from "@/lib/data/supabase";
import {
  getJoinedCount,
  getRemainingOpenings,
  paginateItems,
} from "@/lib/rules/job-insights";
import { useDemoStore } from "@/lib/store/demo-store";

export function JobDiscoveryView() {
  const {
    db,
    role,
    isLiveSupabase,
    liveStatus,
    liveIsRecruiter,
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
  const [page, setPage] = useState(1);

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

  const usePublicJobFeed =
    isLiveSupabase && (!liveIsRecruiter || liveStatus !== "connected");

  useEffect(() => {
    if (!usePublicJobFeed || liveStatus === "loading") {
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
  }, [usePublicJobFeed, liveStatus]);

  const allJobs: PublicOpenJob[] = useMemo(() => {
    if (usePublicJobFeed) {
      return (publicJobs ?? []).filter(
        (j) => (j.remainingOpenings ?? j.openings) > 0,
      );
    }
    return db.jobs
      .filter((j) => {
        if (j.status !== "open") return false;
        return getRemainingOpenings(j, db.applications) > 0;
      })
      .map((j) => {
        const client = db.clients.find((c) => c.id === j.clientId);
        const joinedCount = getJoinedCount(j.id, db.applications);
        return {
          id: j.id,
          title: j.title,
          category: j.category,
          location: j.location,
          openings: j.openings,
          joinedCount,
          remainingOpenings: Math.max(0, j.openings - joinedCount),
          compensation: j.compensation,
          summary: j.summary,
          clientName: client?.name ?? "Hiring Partner",
          createdAt: j.createdAt,
        };
      });
  }, [db.jobs, db.clients, db.applications, usePublicJobFeed, publicJobs]);

  const categories = useMemo(() => {
    const set = new Set(allJobs.map((j) => j.category).filter(Boolean));
    return ["all", ...Array.from(set).sort()];
  }, [allJobs]);

  const locations = useMemo(() => {
    const set = new Set(allJobs.map((j) => j.location).filter(Boolean));
    return Array.from(set).sort();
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

  const { pageItems, page: safePage, totalPages } = useMemo(
    () => paginateItems(filteredJobs, page, 6),
    [filteredJobs, page],
  );

  const handleApply = async (jobId: string) => {
    if (isLiveSupabase && liveStatus !== "connected") {
      pushToast({
        title: "Candidate sign-in required",
        description: "Sign in via /portal/login to apply to this role.",
        variant: "warning",
      });
      return;
    }
    if (!activeCandidate && !(isLiveSupabase && !liveIsRecruiter)) {
      pushToast({
        title: "Sign in to apply",
        description: "Open the Candidate Portal or sign in to submit your application.",
        variant: "warning",
      });
      return;
    }

    setApplyingJobId(jobId);
    const res = await applyToJob(jobId, activeCandidate?.id ?? "");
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
      {/* Royal-blue delivery-style search & location header */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-navy via-brand-royal to-brand-sky p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <MapPin className="h-3.5 w-3.5 text-emerald-300" />
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              aria-label="Filter by location"
              className="bg-transparent text-xs font-semibold text-white focus:outline-none [&>option]:text-slate-900"
            >
              <option value="">All locations</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
          <Badge className="border-white/20 bg-white/15 text-xs text-white hover:bg-white/20">
            {filteredJobs.length} open role{filteredJobs.length === 1 ? "" : "s"}
          </Badge>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Find your next opportunity
        </h1>
        <p className="mt-1 text-sm text-blue-100">
          Search open mandates by role, skill, category, or hiring partner.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for roles, skills or hiring partners"
              className="h-10 rounded-full border-0 bg-white pl-10 text-slate-900 shadow-sm placeholder:text-slate-400"
              aria-label="Search open jobs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-10 rounded-full border-0 bg-white px-4 text-sm font-medium text-slate-800 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "all" ? "All categories" : cat}
              </option>
            ))}
          </select>
        </div>
      </section>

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
              ? "No open roles published right now. Check back soon or sign in to manage mandates."
              : "No open roles match your filters."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {pageItems.map((job) => {
            const alreadyApplied = appliedJobIds.has(job.id);
            const busy = applyingJobId === job.id;

            return (
              <Card
                key={job.id}
                className="animate-fade-up flex flex-col transition-all duration-200 hover:-translate-y-[1px] hover:border-slate-300/90 hover:surface-card-hover"
              >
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
                      {job.remainingOpenings !== undefined &&
                      job.remainingOpenings < job.openings
                        ? `${job.remainingOpenings} of ${job.openings} left`
                        : `${job.openings} open`}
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
  );
}
