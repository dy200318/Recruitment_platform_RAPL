"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Clock,
  Download,
  Lock,
  MapPin,
  UserCheck,
  X,
} from "lucide-react";
import { PredictiveCandidateSearch } from "./predictive-search";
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
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import {
  fetchCandidatesPageLive,
  insertAuditLogLive,
  type LiveCandidateSummaryRow,
} from "@/lib/data/supabase/live-db";
import { buildCandidatesCsv } from "@/lib/rules/csv";
import { paginateItems } from "@/lib/rules/job-insights";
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
  const [page, setPage] = useState(1);
  const [serverPage, setServerPage] = useState<{
    key: string;
    rows: LiveCandidateSummaryRow[];
    totalCount: number;
  } | null>(null);

  const useServerPaging =
    isLiveSupabase && liveStatus === "connected" && stageFilter === "all";
  const serverQueryKey = useMemo(
    () =>
      JSON.stringify({
        q: query.trim(),
        city: cityFilter.trim(),
        maxNotice: maxNoticeDays.trim(),
        page,
      }),
    [query, cityFilter, maxNoticeDays, page],
  );

  useEffect(() => {
    if (!useServerPaging) {
      setServerPage(null);
      return;
    }
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LIVE_TOKEN_KEY)
        : null;
    if (!token) return;

    let cancelled = false;
    const maxNotice = maxNoticeDays.trim() ? Number(maxNoticeDays) : null;
    const timer = window.setTimeout(() => {
      fetchCandidatesPageLive(token, {
        query: query.trim() || undefined,
        city: cityFilter.trim() || undefined,
        maxNoticeDays:
          maxNotice !== null && Number.isFinite(maxNotice) ? maxNotice : null,
        limit: 10,
        offset: (page - 1) * 10,
      })
        .then((res) => {
          if (!cancelled) setServerPage({ ...res, key: serverQueryKey });
        })
        .catch(() => {
          if (!cancelled) setServerPage(null);
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [useServerPaging, serverQueryKey, query, cityFilter, maxNoticeDays, page, db.candidates.length]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromUrl = () => {
      const sp = new URLSearchParams(window.location.search);
      setQuery(sp.get("q") ?? "");
      setPage(1);
    };
    const handleQuickSearchEvent = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ q?: string }>;
      setQuery(customEvt.detail?.q ?? "");
      setPage(1);
    };

    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    window.addEventListener("ra:candidate-search", handleQuickSearchEvent);
    return () => {
      window.removeEventListener("popstate", syncFromUrl);
      window.removeEventListener("ra:candidate-search", handleQuickSearchEvent);
    };
  }, []);

  const hasActiveFilters = Boolean(
    query.trim() ||
      cityFilter.trim() ||
      stageFilter !== "all" ||
      maxNoticeDays.trim(),
  );

  const handleClearFilters = () => {
    setQuery("");
    setCityFilter("");
    setStageFilter("all");
    setMaxNoticeDays("");
    setPage(1);
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const cities = useMemo(() => {
    const set = new Set(db.candidates.map((c) => c.city).filter(Boolean));
    return Array.from(set).sort();
  }, [db.candidates]);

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

  const localPaginated = useMemo(
    () => paginateItems(rows, page, 10),
    [rows, page],
  );

  const activeServerRows = useMemo(() => {
    if (!useServerPaging || !serverPage || serverPage.key !== serverQueryKey) {
      return null;
    }
    if (serverPage.totalCount === 0 && rows.length > 0) return null;
    return serverPage.rows.map((cand) => {
      const application = db.applications.find((a) => a.candidateId === cand.id);
      const job = application
        ? db.jobs.find((j) => j.id === application.jobId)
        : undefined;
      return { candidate: cand, application, job };
    });
  }, [useServerPaging, serverPage, serverQueryKey, rows.length, db.applications, db.jobs]);

  const pageItems = activeServerRows ?? localPaginated.pageItems;
  const usingServerTotals = Boolean(activeServerRows && serverPage);
  const totalCount = usingServerTotals ? serverPage!.totalCount : rows.length;
  const totalPages = usingServerTotals
    ? Math.max(1, Math.ceil(serverPage!.totalCount / 10))
    : localPaginated.totalPages;
  const safePage = usingServerTotals
    ? Math.min(Math.max(1, page), totalPages)
    : localPaginated.page;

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
      {/* Royal-blue delivery-style search & location header */}
      <section className="relative z-10 rounded-2xl bg-gradient-to-br from-brand-navy via-brand-royal to-brand-sky p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <MapPin className="h-3.5 w-3.5 text-emerald-300" />
            <Select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter by city"
              className="gap-1 bg-transparent text-xs font-semibold text-white focus-within:ring-white/50"
              chevronClassName="text-white/90"
            >
              <option value="">All locations</option>
              {cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-white/20 bg-white/15 text-xs text-white hover:bg-white/20">
              <UserCheck className="mr-1 h-3.5 w-3.5" />
              {totalCount} match{totalCount === 1 ? "" : "es"}
            </Badge>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={rows.length === 0}
              onClick={() => void handleExportCsv()}
              className="bg-white text-brand-navy hover:bg-blue-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Search candidates
        </h1>
        <p className="mt-1 text-sm text-blue-100">
          Filter tenant-scoped talent by name, skills, location, notice period, or stage.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <PredictiveCandidateSearch
            value={query}
            onChange={(next) => {
              setQuery(next);
              setPage(1);
            }}
            onSubmitQuery={(next) => {
              setQuery(next);
              setPage(1);
              if (typeof window !== "undefined") {
                const url = next
                  ? `/candidates?q=${encodeURIComponent(next)}`
                  : "/candidates";
                window.history.replaceState(null, "", url);
              }
            }}
            placeholder="Search for candidates, skills or more"
            ariaLabel="Search candidates"
            variant="hero"
            className="sm:col-span-2"
          />
          <Select
            fullWidth
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as Stage | "all")}
            aria-label="Filter by pipeline stage"
            className="h-10 rounded-full border-0 bg-white px-4 text-sm font-medium text-slate-800 shadow-sm focus-within:ring-white/60"
          >
            <option value="all">All stages</option>
            {ALL_STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_META[stage].label}
              </option>
            ))}
          </Select>
          <div className="relative">
            <Clock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <Input
              type="number"
              min={0}
              value={maxNoticeDays}
              onChange={(e) => setMaxNoticeDays(e.target.value)}
              placeholder="Max notice (days)"
              className="h-10 rounded-full border-0 bg-white pl-10 text-slate-900 shadow-sm placeholder:text-slate-400"
              aria-label="Maximum notice period in days"
            />
          </div>
        </div>
      </section>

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
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-brand-navy ring-1 ring-blue-100">
                <Lock className="h-5 w-5" />
              </div>
              <div className="max-w-sm space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Recruiter sign-in required
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Sign in to your Right Advisors workspace to search and filter
                  private, tenant-scoped candidates.
                </p>
              </div>
              <Link
                href="/login"
                className="mt-1 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-brand-navy px-5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-royal"
              >
                Sign in to continue →
              </Link>
            </div>
          ) : pageItems.length === 0 ? (
            hasActiveFilters ? (
              <div
                role="alert"
                className="m-5 flex flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-6 py-10 text-center"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 ring-1 ring-rose-200">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div className="max-w-md space-y-1">
                  <h3 className="text-base font-bold text-rose-950">
                    Candidate not found
                  </h3>
                  <p className="text-xs leading-relaxed text-rose-800">
                    {query.trim()
                      ? `No candidate matched "${query.trim()}". Check the spelling or try a different name, skill, city, or filter.`
                      : "No candidates matched your selected location, stage, or notice-period filters."}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClearFilters}
                  className="mt-1 border-rose-300 bg-white text-rose-800 hover:bg-rose-100"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear search &amp; filters
                </Button>
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No candidates added yet.
              </div>
            )
          ) : (
            pageItems.map(({ candidate, application, job }) => (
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
                        <span
                          className={cn(
                            "text-[11px] text-muted-foreground",
                            candidate.skills.length > 0 && "ml-1",
                          )}
                        >
                          {candidate.skills.length > 0 ? "• " : ""}
                          {job.title}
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

      <Pagination
        page={safePage}
        totalPages={totalPages}
        onPageChange={(next) => {
          setPage(next);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </div>
  );
}
