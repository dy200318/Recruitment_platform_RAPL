"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { CandidateProfileView } from "./candidate-profile-view";

interface CandidateDrawerProps {
  candidateId: string | null;
  onClose: () => void;
}

export function CandidateDrawer({
  candidateId,
  onClose,
}: CandidateDrawerProps) {
  useEffect(() => {
    if (!candidateId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [candidateId, onClose]);

  if (!candidateId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Candidate profile drawer"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-background shadow-2xl">
        <div className="flex items-center justify-between border-b border-border bg-white px-5 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Candidate quick profile
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close candidate drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <CandidateProfileView candidateId={candidateId} compact />
        </div>
      </div>
    </div>
  );
}
