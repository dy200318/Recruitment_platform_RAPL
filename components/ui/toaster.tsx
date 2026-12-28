"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils";

export function Toaster() {
  const { toasts, dismissToast } = useDemoStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed right-4 top-24 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === "success"
            ? CheckCircle2
            : toast.variant === "error"
              ? XCircle
              : toast.variant === "warning"
                ? AlertTriangle
                : Info;

        return (
          <div
            key={toast.id}
            role="status"
            className={cn(
              "flex items-start gap-3 rounded-lg border border-l-4 bg-white p-3.5 shadow-xl transition-all",
              toast.variant === "success" && "border-emerald-200 border-l-emerald-500",
              toast.variant === "error" && "border-rose-300 border-l-rose-600 bg-rose-50",
              toast.variant === "warning" && "border-amber-200 border-l-amber-500 bg-amber-50",
              toast.variant === "default" && "border-slate-200 border-l-brand-navy",
            )}
          >
            <Icon
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                toast.variant === "success" && "text-emerald-600",
                toast.variant === "error" && "text-rose-600",
                toast.variant === "warning" && "text-amber-600",
                toast.variant === "default" && "text-brand-navy",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">
                {toast.title}
              </p>
              {toast.description ? (
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  {toast.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
