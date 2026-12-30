"use client";

import { getPaginationRange } from "@/lib/rules/job-insights";
import { cn } from "@/lib/utils";

interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const tokens = getPaginationRange(page, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-center gap-1 pt-2"
    >
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className="h-8 rounded-md border border-border bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
      >
        Previous
      </button>

      {tokens.map((tok, idx) =>
        tok === "..." ? (
          <span
            key={`ellipsis-${idx}`}
            className="px-2 text-xs font-medium text-slate-400"
          >
            …
          </span>
        ) : (
          <button
            key={tok}
            type="button"
            onClick={() => onPageChange(tok)}
            aria-current={tok === page ? "page" : undefined}
            className={cn(
              "font-tabular h-8 min-w-[32px] rounded-lg border px-2 text-xs font-semibold transition-all duration-150 active:scale-[0.97]",
              tok === page
                ? "border-brand-navy bg-brand-navy text-white shadow-[0_1px_2px_rgba(43,63,150,0.28)]"
                : "border-border bg-white text-slate-700 hover:border-slate-300 hover:bg-blue-50/70 hover:text-brand-navy",
            )}
          >
            {tok}
          </button>
        ),
      )}

      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        className="h-8 rounded-md border border-border bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
      >
        Next
      </button>
    </nav>
  );
}
