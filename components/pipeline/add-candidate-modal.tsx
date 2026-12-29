"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDemoStore } from "@/lib/store/demo-store";

interface AddCandidateModalProps {
  jobId: string;
  jobTitle: string;
  onClose: () => void;
}

export function AddCandidateModal({
  jobId,
  jobTitle,
  onClose,
}: AddCandidateModalProps) {
  const { db, createCandidate } = useDemoStore();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    city: "",
    currentTitle: "",
    expYears: "3",
    noticeDays: "30",
    expectedCtc: "",
    skills: "",
  });

  const duplicateCandidate = useMemo(() => {
    const email = form.email.trim().toLowerCase();
    if (!email || !email.includes("@")) return null;
    return (
      db.candidates.find((c) => c.email.trim().toLowerCase() === email) ?? null
    );
  }, [db.candidates, form.email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim() || !form.email.trim()) {
      setError("Full name and email are required.");
      return;
    }

    setSubmitting(true);
    const res = await createCandidate({
      jobId,
      fullName: form.fullName,
      email: form.email,
      phone: form.phone,
      city: form.city,
      currentTitle: form.currentTitle,
      expMonths: Math.max(0, Math.round((Number(form.expYears) || 0) * 12)),
      noticeDays: Math.max(0, Number(form.noticeDays) || 0),
      expectedCtc: form.expectedCtc,
      skills: form.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to create candidate.");
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add candidate"
    >
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg rounded-xl border border-border bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Add candidate
            </h2>
            <p className="text-xs text-muted-foreground">{jobTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Full name *
              </label>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm((s) => ({ ...s, fullName: e.target.value }))}
                placeholder="Priya Nair"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Email *
              </label>
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                placeholder="priya@example.demo"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Phone
              </label>
              <Input
                value={form.phone}
                onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                placeholder="+91-9800000000"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                City
              </label>
              <Input
                value={form.city}
                onChange={(e) => setForm((s) => ({ ...s, city: e.target.value }))}
                placeholder="Kochi"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Current role
              </label>
              <Input
                value={form.currentTitle}
                onChange={(e) => setForm((s) => ({ ...s, currentTitle: e.target.value }))}
                placeholder="ICU Nurse"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Expected pay
              </label>
              <Input
                value={form.expectedCtc}
                onChange={(e) => setForm((s) => ({ ...s, expectedCtc: e.target.value }))}
                placeholder="€3,400/mo"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Experience (years)
              </label>
              <Input
                type="number"
                step="0.5"
                min="0"
                value={form.expYears}
                onChange={(e) => setForm((s) => ({ ...s, expYears: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Notice (days)
              </label>
              <Input
                type="number"
                min="0"
                value={form.noticeDays}
                onChange={(e) => setForm((s) => ({ ...s, noticeDays: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Skills (comma-separated)
            </label>
            <Input
              value={form.skills}
              onChange={(e) => setForm((s) => ({ ...s, skills: e.target.value }))}
              placeholder="ICU Care, German B2, ACLS"
            />
          </div>

          {duplicateCandidate ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                A candidate with this email already exists:{" "}
                <Link
                  href={`/candidates/${duplicateCandidate.id}`}
                  onClick={onClose}
                  className="font-semibold underline"
                >
                  {duplicateCandidate.fullName}
                </Link>
                . Submitting may create a duplicate error.
              </span>
            </div>
          ) : null}

          {error ? (
            <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" size="sm" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              {submitting ? "Saving..." : "Add to Sourced"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
