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
    <div className="space-y-2.5">
      <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100/90 p-[1px]">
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
                    "h-full rounded-full transition-all duration-300",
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
              "font-tabular inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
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
