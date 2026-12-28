import { ALL_STAGES, STAGE_META } from "@/lib/rules/stages";
import type { Stage } from "@/lib/types";
import { cn } from "@/lib/utils";

interface StageSummaryBarProps {
  counts: Record<Stage, number>;
  total: number;
}

export function StageSummaryBar({ counts, total }: StageSummaryBarProps) {
  const nonZeroStages = ALL_STAGES.filter((s) => counts[s] > 0);

  return (
    <div className="space-y-2">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        {total === 0
          ? null
          : nonZeroStages.map((stage) => {
              const pct = (counts[stage] / total) * 100;
              return (
                <div
                  key={stage}
                  style={{ width: `${pct}%` }}
                  title={`${STAGE_META[stage].label}: ${counts[stage]}`}
                  className={cn(
                    "h-full transition-all first:rounded-l-full last:rounded-r-full",
                    STAGE_META[stage].barClass,
                  )}
                />
              );
            })}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {nonZeroStages.map((stage) => (
          <span
            key={stage}
            className={cn(
              "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium",
              STAGE_META[stage].badgeClass,
            )}
          >
            <span
              className={cn("h-1.5 w-1.5 rounded-full", STAGE_META[stage].barClass)}
            />
            {STAGE_META[stage].shortLabel}: {counts[stage]}
          </span>
        ))}
      </div>
    </div>
  );
}
