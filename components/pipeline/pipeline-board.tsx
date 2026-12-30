"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Loader2,
  MapPin,
  Share2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CandidateDrawer } from "@/components/candidate/candidate-drawer";
import { AddCandidateModal } from "./add-candidate-modal";
import { ALL_STAGES, STAGE_META } from "@/lib/rules/stages";
import { useDemoStore } from "@/lib/store/demo-store";
import type { PipelineCardData, Stage } from "@/lib/types";
import { CandidateCard } from "./candidate-card";
import { StageColumn } from "./stage-column";

interface PipelineBoardProps {
  jobId: string;
}

export function PipelineBoard({ jobId }: PipelineBoardProps) {
  const router = useRouter();
  const {
    getPipeline,
    moveStage,
    createShortlist,
    setActiveShortlistToken,
    isLiveSupabase,
    liveStatus,
    pushToast,
  } = useDemoStore();
  const pipeline = getPipeline(jobId);

  const [draggingCard, setDraggingCard] = useState<PipelineCardData | null>(null);
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [drawerCandidateId, setDrawerCandidateId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewFilter, setViewFilter] = useState<"all" | "hot">("all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    setViewFilter(sp.get("view") === "hot" ? "hot" : "all");
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor),
  );

  const allCardsMap = useMemo(() => {
    const map = new Map<string, PipelineCardData>();
    if (!pipeline) return map;
    for (const stage of ALL_STAGES) {
      for (const item of pipeline.columns[stage]) {
        map.set(item.application.id, item);
      }
    }
    return map;
  }, [pipeline]);

  if (!pipeline) {
    if (isLiveSupabase && liveStatus === "loading") {
      return (
        <div className="mx-auto flex max-w-2xl items-center justify-center gap-2 rounded-xl border border-border bg-white p-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-brand-navy" />
          Loading live pipeline board...
        </div>
      );
    }
    const needsAuth = isLiveSupabase && liveStatus === "unauthenticated";
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-border bg-white p-10 text-center">
        <h1 className="text-xl font-bold text-slate-900">
          {needsAuth ? "Recruiter sign-in required" : "Job not found"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {needsAuth
            ? "Sign in to load this live pipeline board from Supabase."
            : "This mandate could not be loaded."}
        </p>
        <Link
          href={needsAuth ? "/login" : "/dashboard"}
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-medium text-white hover:bg-brand-royal"
        >
          {needsAuth ? null : <ArrowLeft className="h-4 w-4" />}
          {needsAuth ? "Sign in to continue →" : "Back to dashboard"}
        </Link>
      </div>
    );
  }

  const { job, client, recruiter, columns, pendingShortlist } = pipeline;
  const totalCandidates = allCardsMap.size;
  const joinedCount = columns.joined.length;
  const remainingOpenings = Math.max(0, job.openings - joinedCount);
  const isFilled = joinedCount >= job.openings;

  const attemptMove = (applicationId: string, toStage: Stage) => {
    const card = allCardsMap.get(applicationId);
    if (!card || card.application.stage === toStage) return;

    const result = moveStage(applicationId, toStage);
    if (!result.ok) {
      const msg = result.error ?? "This stage move is not allowed.";
      setBlockedMessage(msg);
      pushToast({
        title: "Move blocked",
        description: msg,
        variant: "error",
      });
      return;
    }

    setBlockedMessage(null);
    pushToast({
      title: `Moved ${card.candidate.fullName} to ${STAGE_META[toStage].label}`,
      description: isLiveSupabase
        ? `Saved to Supabase (from ${STAGE_META[card.application.stage].label}).`
        : `Updated in memory (from ${STAGE_META[card.application.stage].label}).`,
      variant: "success",
    });
  };

  const handleDragStart = (event: DragStartEvent) => {
    const appId = String(event.active.id);
    const card = allCardsMap.get(appId) ?? null;
    setDraggingCard(card);
    setBlockedMessage(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setDraggingCard(null);
    if (!over) return;

    const applicationId = String(active.id);
    const targetStage = String(over.id) as Stage;
    if (!ALL_STAGES.includes(targetStage)) return;

    attemptMove(applicationId, targetStage);
  };

  const handleToggleSelect = (applicationId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(applicationId)) {
        next.delete(applicationId);
      } else {
        next.add(applicationId);
      }
      return next;
    });
  };

  const handleCreateShortlist = () => {
    if (selectedIds.size === 0) {
      pushToast({
        title: "Select at least one candidate",
        description: "Tick candidate cards to include them in the client shortlist.",
        variant: "warning",
      });
      return;
    }

    const created = createShortlist(job.id, Array.from(selectedIds));
    setSelectionMode(false);
    setSelectedIds(new Set());
    router.push(
      isLiveSupabase ? `/s/${created.token}` : "/s/demo-shortlist-01",
    );
  };

  return (
    <div className="space-y-4">
      {/* Job header */}
      <div className="rounded-xl border border-border bg-white p-5 shadow-[0_1px_2px_rgba(15,43,70,0.04)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-brand-navy"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All mandates
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {job.title}
              </h1>
              <Badge
                variant={
                  job.status === "open"
                    ? "success"
                    : job.status === "on_hold"
                      ? "warning"
                      : "destructive"
                }
                className="capitalize"
              >
                {job.status.replace("_", " ")}
              </Badge>
              <Badge variant={isFilled ? "secondary" : "accent"}>
                {isFilled
                  ? `Filled (${joinedCount}/${job.openings})`
                  : `${remainingOpenings} of ${job.openings} openings left`}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="font-semibold text-slate-700">{client.name}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {totalCandidates} candidates in pipeline
              </span>
              <span>Owner: {recruiter.fullName}</span>
              <span className="font-medium text-slate-700">{job.compensation}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pendingShortlist ? (
              <Link
                href={
                  isLiveSupabase
                    ? `/s/${pendingShortlist.token}`
                    : "/s/demo-shortlist-01"
                }
                onClick={() => setActiveShortlistToken(pendingShortlist.token)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-violet-200 bg-violet-50 px-3 text-xs font-medium text-violet-800 hover:bg-violet-100"
              >
                <Share2 className="h-3.5 w-3.5" />
                Pending shortlist ({pendingShortlist.items.filter((i) => i.decision === "pending").length})
              </Link>
            ) : null}

            {selectionMode ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectionMode(false);
                    setSelectedIds(new Set());
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </Button>
                <Button
                  variant="accent"
                  size="sm"
                  onClick={handleCreateShortlist}
                >
                  <Check className="h-3.5 w-3.5" />
                  Send client link ({selectedIds.size})
                </Button>
              </>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() => setSelectionMode(true)}
              >
                <Share2 className="h-3.5 w-3.5" />
                Submit for client review
              </Button>
            )}
            {isLiveSupabase && liveStatus === "connected" ? (
              <Button
                variant="accent"
                size="sm"
                onClick={() => setShowAddModal(true)}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add candidate
              </Button>
            ) : null}
          </div>
        </div>

        {/* Auto-closed ghost-job guard banner */}
        {isFilled ? (
          <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-brand-navy">
            <strong>All openings filled ({joinedCount}/{job.openings}):</strong>{" "}
            this mandate is automatically closed and removed from the candidate
            job portal so it does not linger as a ghost job.
          </div>
        ) : null}

        {/* Helpful hint strip */}
        {viewFilter === "hot" ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span>
              <strong>Hot Leads focus:</strong> showing active screened, submitted, shortlisted, interview, and offer stages.
            </span>
            <button
              type="button"
              onClick={() => setViewFilter("all")}
              className="font-bold text-brand-navy hover:underline"
            >
              Show all 9 stages
            </button>
          </div>
        ) : (
          <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
            {selectionMode ? (
              <span className="font-medium text-brand-teal">
                Selection mode: only <strong>Screened</strong> and{" "}
                <strong>Submitted</strong> candidates can be sent to the client.
                Selected Screened cards automatically move to Submitted.
              </span>
            ) : (
              <>
                Drag cards between columns (or use the stage dropdown on any card on mobile).
                Try dragging <strong>Screened → Submitted</strong> (allowed) vs.{" "}
                <strong>Sourced → Offer</strong> (blocked by stage rules).
              </>
            )}
          </p>
        )}
      </div>

      {/* Inline blocked-move banner */}
      {blockedMessage ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Stage transition blocked</p>
              <p className="mt-0.5 text-xs text-rose-800">{blockedMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBlockedMessage(null)}
            className="rounded p-1 text-rose-600 hover:bg-rose-100"
            aria-label="Dismiss alert"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Horizontal scrollable Kanban board */}
      <DndContext
        id={`pipeline-board-${job.id}`}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="pipeline-scroll -mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex items-stretch gap-3">
            {(viewFilter === "hot"
              ? ALL_STAGES.filter((s) =>
                  [
                    "screened",
                    "submitted",
                    "client_shortlisted",
                    "interview",
                    "offer",
                  ].includes(s),
                )
              : ALL_STAGES
            ).map((stage) => (
              <StageColumn
                key={stage}
                stage={stage}
                cards={columns[stage]}
                draggingFromStage={draggingCard?.application.stage ?? null}
                selectionMode={selectionMode}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                onQuickMove={attemptMove}
                onOpenCandidate={setDrawerCandidateId}
              />
            ))}
          </div>
        </div>

        <DragOverlay>
          {draggingCard ? (
            <div className="w-[252px]">
              <CandidateCard
                data={draggingCard}
                selectionMode={false}
                selected={false}
                onToggleSelect={() => {}}
                onQuickMove={() => {}}
                onOpenCandidate={() => {}}
                isOverlay
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <CandidateDrawer
        candidateId={drawerCandidateId}
        onClose={() => setDrawerCandidateId(null)}
      />
      {showAddModal ? (
        <AddCandidateModal
          jobId={job.id}
          jobTitle={job.title}
          onClose={() => setShowAddModal(false)}
        />
      ) : null}
    </div>
  );
}
