"use client";

import { useState } from "react";
import Link from "next/link";
import { HelpCircle, ShieldCheck, X } from "lucide-react";

export function HelpFab() {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end gap-2">
      {open ? (
        <div
          role="dialog"
          aria-label="Workspace help"
          className="w-72 rounded-xl border border-border bg-white p-4 shadow-2xl"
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
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
            <li>
              <strong>3-bucket job cards:</strong> Click <em>Responses</em>,{" "}
              <em>Hot Leads</em>, or <em>Candidates</em> to jump straight into
              filtered pipelines.
            </li>
            <li>
              <strong>Stage rules:</strong> <em>Offer</em> is forward/exit-only;{" "}
              <em>Joined</em> is terminal. Invalid drops are blocked cleanly.
            </li>
            <li className="flex items-start gap-1.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                Public <code>/s/[token]</code> links hide phone, email, expected
                pay, and private notes automatically.
              </span>
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5 text-xs">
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
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand-navy px-4 text-xs font-bold text-white shadow-lg transition-colors hover:bg-brand-royal"
        aria-expanded={open}
      >
        <HelpCircle className="h-4 w-4" />
        Help
      </button>
    </div>
  );
}
