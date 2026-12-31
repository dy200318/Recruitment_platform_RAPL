"use client";

import { useState } from "react";
import Link from "next/link";
import { HelpCircle, ShieldCheck, X } from "lucide-react";
import { useDemoStore } from "@/lib/store/demo-store";

export function HelpFab() {
  const [open, setOpen] = useState(false);
  const { role, isLiveSupabase, liveStatus, liveIsRecruiter } = useDemoStore();
  const isCandidate =
    (isLiveSupabase && liveStatus === "connected" && !liveIsRecruiter) ||
    role === "candidate";

  return (
    <div className="fixed bottom-3 right-3 z-30 flex flex-col items-end gap-2 lg:bottom-4 lg:right-4">
      {open ? (
        <div
          role="dialog"
          aria-label="Workspace help"
          className="animate-fade-up w-72 rounded-2xl border border-border/90 bg-white/95 p-4 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] backdrop-blur"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <p className="text-sm font-bold text-brand-navy">Quick help</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close help"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {isCandidate ? (
            <>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                <li>
                  <strong>Apply once per role:</strong> Open <em>Browse Jobs</em>{" "}
                  to discover open mandates and apply instantly.
                </li>
                <li>
                  <strong>Track updates:</strong> Use <em>Applied Jobs</em> and
                  the notification bell to follow stage moves and interview
                  slots.
                </li>
                <li className="flex items-start gap-1.5">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>
                    Your resume and contact details are stored privately and
                    protected by Row-Level Security.
                  </span>
                </li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-2.5 text-xs">
                <Link
                  href="/jobs"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-brand-navy hover:underline"
                >
                  Browse Jobs →
                </Link>
                <Link
                  href="/jobs/?tab=applied"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Applied Jobs →
                </Link>
                <Link
                  href="/portal"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-brand-sky hover:underline"
                >
                  Portal →
                </Link>
              </div>
            </>
          ) : (
            <>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                <li>
                  <strong>3-bucket job cards:</strong> Click <em>Responses</em>,{" "}
                  <em>Hot Leads</em>, or <em>Candidates</em> to jump straight
                  into filtered pipelines.
                </li>
                <li>
                  <strong>Stage rules:</strong> <em>Offer</em> is
                  forward/exit-only; <em>Joined</em> is terminal. Invalid drops
                  are blocked cleanly.
                </li>
                <li className="flex items-start gap-1.5">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>
                    Public <code>/s/[token]</code> links hide phone, email,
                    expected pay, and private notes automatically.
                  </span>
                </li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-2.5 text-xs">
                <Link
                  href="/reports"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-brand-navy hover:underline"
                >
                  Reports →
                </Link>
                <Link
                  href="/admin"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-brand-navy hover:underline"
                >
                  Admin &amp; Privacy →
                </Link>
                <Link
                  href="/portal"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-brand-sky hover:underline"
                >
                  Candidate Portal →
                </Link>
              </div>
            </>
          )}
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="Quick help"
        aria-label="Quick help"
        className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-full bg-brand-navy/95 text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(43,63,150,0.5),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur transition-all duration-150 hover:-translate-y-[1px] hover:bg-brand-royal active:scale-[0.97] lg:w-auto lg:px-3.5"
        aria-expanded={open}
      >
        <HelpCircle className="h-4 w-4 shrink-0" />
        <span className="hidden lg:inline">Help</span>
      </button>
    </div>
  );
}
