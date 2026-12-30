import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: number | string;
  hint: string;
  icon: LucideIcon;
  tone?: "navy" | "teal" | "amber" | "emerald";
}

const TONE_MAP = {
  navy: {
    bar: "from-brand-navy to-brand-sky",
    icon: "bg-blue-50 text-brand-navy ring-blue-200/70",
  },
  teal: {
    bar: "from-emerald-600 to-teal-500",
    icon: "bg-teal-50 text-teal-700 ring-teal-200/70",
  },
  amber: {
    bar: "from-amber-500 to-orange-400",
    icon: "bg-amber-50 text-amber-700 ring-amber-200/70",
  },
  emerald: {
    bar: "from-emerald-600 to-emerald-400",
    icon: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
  },
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "navy",
}: StatCardProps) {
  const styles = TONE_MAP[tone];
  return (
    <Card className="group relative overflow-hidden hover:border-slate-300/90 hover:surface-card-hover">
      <div
        className={cn(
          "h-[2px] w-full bg-gradient-to-r opacity-75 transition-opacity group-hover:opacity-100",
          styles.bar,
        )}
      />
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {label}
            </p>
            <p className="font-tabular mt-2 text-3xl font-extrabold tracking-[-0.03em] text-slate-900">
              {value}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
          </div>
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset transition-transform duration-200 group-hover:scale-105",
              styles.icon,
            )}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
