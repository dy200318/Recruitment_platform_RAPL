"use client";

import { useState } from "react";
import { Briefcase, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useDemoStore } from "@/lib/store/demo-store";

interface AddJobModalProps {
  onClose: () => void;
}

export function AddJobModal({ onClose }: AddJobModalProps) {
  const { db, createJob } = useDemoStore();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useNewClient, setUseNewClient] = useState(db.clients.length === 0);

  const [form, setForm] = useState({
    title: "",
    clientId: db.clients[0]?.id ?? "",
    category: "Healthcare",
    location: "",
    openings: "1",
    compensation: "",
    summary: "",
    newClientName: "",
    newClientCountry: "India",
    newClientSector: "General",
    newClientContactName: "",
    newClientContactEmail: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.title.trim()) {
      setError("Job title is required.");
      return;
    }

    if (useNewClient && !form.newClientName.trim()) {
      setError("Client name is required when creating a new client.");
      return;
    }

    if (!useNewClient && !form.clientId) {
      setError("Please select a client or create a new one.");
      return;
    }

    setSubmitting(true);
    const res = await createJob({
      title: form.title,
      category: form.category,
      location: form.location,
      openings: Math.max(1, Number(form.openings) || 1),
      compensation: form.compensation,
      summary: form.summary,
      ...(useNewClient
        ? {
            newClient: {
              name: form.newClientName,
              country: form.newClientCountry,
              sector: form.newClientSector,
              contactName: form.newClientContactName,
              contactEmail: form.newClientContactEmail,
            },
          }
        : { clientId: form.clientId }),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to create job.");
      return;
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add job"
    >
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Add new job / mandate
            </h2>
            <p className="text-xs text-muted-foreground">
              Creates an open role with its own drag-and-drop pipeline board.
            </p>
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Job title *
            </label>
            <Input
              required
              value={form.title}
              onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
              placeholder="ICU Staff Nurse — Berlin"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Client *
              </span>
              {db.clients.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setUseNewClient((v) => !v)}
                  className="text-[11px] font-semibold text-brand-teal hover:underline"
                >
                  {useNewClient ? "Pick existing client" : "+ Create new client"}
                </button>
              ) : null}
            </div>

            {useNewClient ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Input
                  required
                  value={form.newClientName}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, newClientName: e.target.value }))
                  }
                  placeholder="Client company name *"
                />
                <Input
                  value={form.newClientContactName}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      newClientContactName: e.target.value,
                    }))
                  }
                  placeholder="Contact person"
                />
                <Input
                  type="email"
                  value={form.newClientContactEmail}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      newClientContactEmail: e.target.value,
                    }))
                  }
                  placeholder="contact@client.com"
                />
                <Input
                  value={form.newClientCountry}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, newClientCountry: e.target.value }))
                  }
                  placeholder="Country"
                />
              </div>
            ) : (
              <Select
                fullWidth
                value={form.clientId}
                onChange={(e) =>
                  setForm((s) => ({ ...s, clientId: e.target.value }))
                }
                aria-label="Select client"
                className="h-9 rounded-md border border-input bg-white px-3 text-xs font-medium text-slate-800 focus-within:border-brand-navy focus-within:ring-1 focus-within:ring-brand-navy/30"
              >
                {db.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.country})
                  </option>
                ))}
              </Select>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Location
              </label>
              <Input
                value={form.location}
                onChange={(e) =>
                  setForm((s) => ({ ...s, location: e.target.value }))
                }
                placeholder="Munich, Germany"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Category
              </label>
              <Input
                value={form.category}
                onChange={(e) =>
                  setForm((s) => ({ ...s, category: e.target.value }))
                }
                placeholder="Healthcare"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Openings
              </label>
              <Input
                type="number"
                min="1"
                value={form.openings}
                onChange={(e) =>
                  setForm((s) => ({ ...s, openings: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Compensation
              </label>
              <Input
                value={form.compensation}
                onChange={(e) =>
                  setForm((s) => ({ ...s, compensation: e.target.value }))
                }
                placeholder="€3,200–€3,800/mo"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Summary
            </label>
            <textarea
              rows={2}
              value={form.summary}
              onChange={(e) =>
                setForm((s) => ({ ...s, summary: e.target.value }))
              }
              placeholder="Role scope, language requirements, shift details..."
              className="w-full rounded-md border border-input bg-white px-3 py-2 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          {error ? (
            <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" size="sm" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Briefcase className="h-3.5 w-3.5" />
              )}
              {submitting ? "Creating..." : "Create job"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
