"use client";

import { useDroppable } from "@dnd-kit/core";
import { STAGE_META, canMoveStage } from "@/lib/rules/stages";
import type { PipelineCardData, Stage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CandidateCard } from "./candidate-card";

interface StageColumnProps {
  stage: Stage;
  cards: PipelineCardData[];
  draggingFromStage: Stage | null;
  selectionMode: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (applicationId: string) => void;
  onQuickMove: (applicationId: string, toStage: Stage) => void;
  onOpenCandidate: (candidateId: string) => void;
}

export function StageColumn({
  stage,
  cards,
  draggingFromStage,
  selectionMode,
  selectedIds,
  onToggleSelect,
  onQuickMove,
  onOpenCandidate,
}: StageColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: stage,
    data: { stage },
  });

  const meta = STAGE_META[stage];
  const isDragActive = draggingFromStage !== null;
  const isValidDrop =
    isDragActive && canMoveStage(draggingFromStage, stage);
  const isInvalidHover = isOver && isDragActive && !isValidDrop;
  const isValidHover = isOver && isDragActive && isValidDrop;

  return (
    <div
      ref={setNodeRef}
      data-stage-column={stage}
      className={cn(
        "flex w-[272px] shrink-0 flex-col rounded-xl border transition-all",
        meta.columnTint,
        isValidHover && "border-brand-teal ring-2 ring-brand-teal/30",
        isInvalidHover && "border-rose-400 bg-rose-50/70 ring-2 ring-rose-300",
        !isOver && isDragActive && isValidDrop && "border-dashed border-brand-teal/50",
        !isOver && (!isDragActive || !isValidDrop) && "border-border",
      )}
    >
      {/* Column header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn("h-2.5 w-2.5 shrink-0 rounded-full", meta.barClass)}
          />
          <h3 className="truncate text-xs font-semibold uppercase tracking-wide text-slate-800">
            {meta.label}
          </h3>
        </div>
        <span className="font-tabular inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-bold text-slate-700 shadow-[0_1px_1px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/90">
          {cards.length}
        </span>
      </div>

      {/* Drop feedback tag while dragging */}
      {isInvalidHover ? (
        <div className="mx-2.5 mt-2 rounded-md border border-rose-200 bg-rose-100 px-2 py-1 text-[11px] font-medium text-rose-800">
          Blocked move — release to see why
        </div>
      ) : null}

      {/* Cards container */}
      <div className="flex min-h-[220px] flex-1 flex-col gap-2.5 p-2.5">
        {cards.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200/90 px-3 py-8 text-center text-xs text-slate-400">
            {isDragActive && isValidDrop ? "Drop here" : "No candidates"}
          </div>
        ) : (
          cards.map((cardData) => (
            <CandidateCard
              key={cardData.application.id}
              data={cardData}
              selectionMode={selectionMode}
              selected={selectedIds.has(cardData.application.id)}
              onToggleSelect={onToggleSelect}
              onQuickMove={onQuickMove}
              onOpenCandidate={onOpenCandidate}
            />
          ))
        )}
      </div>
    </div>
  );
}
