"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, MapPin, Search, Sparkles } from "lucide-react";
import {
  searchCandidateSuggestionsLive,
  type LiveCandidateSummaryRow,
} from "@/lib/data/supabase/live-db";
import { buildCandidateSuggestions } from "@/lib/rules/search";
import { ensureFreshAccessToken } from "@/lib/data/supabase/auth";
import { STAGE_META } from "@/lib/rules/stages";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn, getInitials } from "@/lib/utils";

interface PredictiveCandidateSearchProps {
  value: string;
  onChange: (next: string) => void;
  onSubmitQuery: (query: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  variant?: "topbar" | "hero";
  className?: string;
}

export function PredictiveCandidateSearch({
  value,
  onChange,
  onSubmitQuery,
  placeholder = "Search candidate",
  ariaLabel = "Search candidates",
  variant = "topbar",
  className,
}: PredictiveCandidateSearchProps) {
  const router = useRouter();
  const { db, isLiveSupabase, liveStatus } = useDemoStore();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [remoteRows, setRemoteRows] = useState<LiveCandidateSummaryRow[] | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const canSearchData = !isLiveSupabase || liveStatus === "connected";

  useEffect(() => {
    const trimmed = value.trim();
    if (!isLiveSupabase || liveStatus !== "connected" || !trimmed) {
      setRemoteRows(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void ensureFreshAccessToken().then((token) => {
        if (cancelled || !token) return;
        searchCandidateSuggestionsLive(token, trimmed, 6)
          .then((rows) => {
            if (!cancelled) setRemoteRows(rows);
          })
          .catch(() => {
            if (!cancelled) setRemoteRows(null);
          });
      });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLiveSupabase, liveStatus, value]);

  const result = useMemo(() => {
    if (!canSearchData) {
      return { candidates: [], skills: [], cities: [], totalMatches: 0 };
    }
    if (isLiveSupabase && remoteRows !== null && remoteRows.length > 0) {
      const appByCand = new Map(db.applications.map((a) => [a.candidateId, a]));
      const jobById = new Map(db.jobs.map((j) => [j.id, j]));
      const needle = value.trim().toLowerCase();
      return {
        candidates: remoteRows.map((c) => {
          const app = appByCand.get(c.id);
          const job = app ? jobById.get(app.jobId) : undefined;
          return {
            id: c.id,
            fullName: c.fullName,
            currentRole: c.currentRole,
            city: c.city,
            stage: app?.stage,
            jobTitle: job?.title,
            matchedSkill: c.skills.find((s) => s.toLowerCase().includes(needle)),
            score: 100,
          };
        }),
        skills: Array.from(
          new Set(
            remoteRows.flatMap((c) =>
              c.skills.filter((s) => s.toLowerCase().includes(needle)),
            ),
          ),
        ).slice(0, 3),
        cities: Array.from(
          new Set(
            remoteRows
              .map((c) => c.city)
              .filter((city) => city && city.toLowerCase().includes(needle)),
          ),
        ).slice(0, 2),
        totalMatches: remoteRows.length,
      };
    }
    return buildCandidateSuggestions(
      value,
      db.candidates,
      db.applications,
      db.jobs,
      6,
    );
  }, [
    canSearchData,
    isLiveSupabase,
    remoteRows,
    value,
    db.candidates,
    db.applications,
    db.jobs,
  ]);

  const flatActions = useMemo(() => {
    const items: (
      | { kind: "candidate"; id: string; label: string }
      | { kind: "query"; value: string }
    )[] = result.candidates.map((c) => ({
      kind: "candidate" as const,
      id: c.id,
      label: c.fullName,
    }));
    for (const skill of result.skills) {
      items.push({ kind: "query" as const, value: skill });
    }
    for (const city of result.cities) {
      items.push({ kind: "query" as const, value: city });
    }
    return items;
  }, [result.candidates, result.skills, result.cities]);

  useEffect(() => {
    const handleOutside = (evt: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(evt.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    setActiveIndex(-1);
  }, [value]);

  const showDropdown = open && canSearchData && value.trim().length > 0;

  const selectCandidate = (candidateId: string) => {
    setOpen(false);
    router.push(`/candidates/${candidateId}`);
  };

  const selectQueryTerm = (term: string) => {
    onChange(term);
    setOpen(false);
    onSubmitQuery(term);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) {
      if (e.key === "ArrowDown" && value.trim().length > 0 && canSearchData) {
        setOpen(true);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" && flatActions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatActions.length);
      return;
    }
    if (e.key === "ArrowUp" && flatActions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev <= 0 ? flatActions.length - 1 : prev - 1,
      );
      return;
    }
    if (e.key === "Enter" && activeIndex >= 0 && flatActions[activeIndex]) {
      e.preventDefault();
      const target = flatActions[activeIndex];
      if (target.kind === "candidate") {
        selectCandidate(target.id);
      } else {
        selectQueryTerm(target.value);
      }
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpen(false);
    onSubmitQuery(value.trim());
  };

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <form onSubmit={handleFormSubmit} className="relative">
        {variant === "hero" ? (
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
        ) : null}

        <input
          type="search"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          className={
            variant === "hero"
              ? "h-10 w-full rounded-full border-0 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/60"
              : "h-8 w-52 rounded-md border border-border bg-slate-50 pl-3 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-navy focus:bg-white focus:outline-none"
          }
        />

        {variant === "topbar" ? (
          <button
            type="submit"
            aria-label="Run candidate search"
            className="absolute right-2 top-1.5 text-slate-400 hover:text-brand-navy"
          >
            <Search className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      {showDropdown ? (
        <div
          id={listboxId}
          role="listbox"
          className={cn(
            "absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-border bg-white text-slate-900 shadow-xl",
            variant === "topbar" ? "min-w-[300px] sm:left-auto sm:right-0 sm:w-80" : "w-full",
          )}
        >
          {result.totalMatches === 0 ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-rose-50 px-3.5 py-3 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">Candidate not found</p>
                <p className="mt-0.5 text-[11px] text-rose-800">
                  No candidate matched &ldquo;{value.trim()}&rdquo;. Check
                  spelling or try a skill/city.
                </p>
              </div>
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto py-1">
              <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Candidates ({result.totalMatches})
              </p>

              {result.candidates.map((cand, idx) => (
                <button
                  key={cand.id}
                  type="button"
                  role="option"
                  aria-selected={activeIndex === idx}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectCandidate(cand.id);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors",
                    activeIndex === idx ? "bg-blue-50" : "hover:bg-slate-50",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-navy text-[11px] font-bold text-white">
                      {getInitials(cand.fullName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {cand.fullName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {cand.currentRole || "Candidate"}
                        {cand.city ? ` • ${cand.city}` : ""}
                        {cand.matchedSkill ? ` • ${cand.matchedSkill}` : ""}
                      </p>
                    </div>
                  </div>
                  {cand.stage ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        STAGE_META[cand.stage].badgeClass,
                      )}
                    >
                      {STAGE_META[cand.stage].shortLabel}
                    </span>
                  ) : null}
                </button>
              ))}

              {result.skills.length > 0 || result.cities.length > 0 ? (
                <div className="mt-1 border-t border-slate-100 px-3 py-2">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Quick filters
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.skills.map((skill, sIdx) => {
                      const flatIdx = result.candidates.length + sIdx;
                      return (
                        <button
                          key={`skill-${skill}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectQueryTerm(skill);
                          }}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                            activeIndex === flatIdx
                              ? "border-brand-navy bg-brand-navy text-white"
                              : "border-blue-200 bg-blue-50 text-brand-navy hover:bg-blue-100",
                          )}
                        >
                          <Sparkles className="h-3 w-3" />
                          {skill}
                        </button>
                      );
                    })}
                    {result.cities.map((city, cIdx) => {
                      const flatIdx =
                        result.candidates.length + result.skills.length + cIdx;
                      return (
                        <button
                          key={`city-${city}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectQueryTerm(city);
                          }}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                            activeIndex === flatIdx
                              ? "border-brand-navy bg-brand-navy text-white"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
                          )}
                        >
                          <MapPin className="h-3 w-3 text-rose-500" />
                          {city}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {result.totalMatches > result.candidates.length ? (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setOpen(false);
                    onSubmitQuery(value.trim());
                  }}
                  className="w-full border-t border-slate-100 px-3 py-2 text-center text-[11px] font-bold text-brand-navy hover:bg-blue-50"
                >
                  View all {result.totalMatches} matches →
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
