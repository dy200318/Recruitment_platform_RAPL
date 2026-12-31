"use client";

import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  CheckSquare,
  Clock,
  GripVertical,
  Square,
  ArrowRightLeft,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import {
  ALL_STAGES,
  STAGE_META,
  canIncludeInShortlist,
  getAllowedTargets,
} from "@/lib/rules/stages";
import type { PipelineCardData, Stage } from "@/lib/types";
import { cn, formatExperience } from "@/lib/utils";

interface CandidateCardProps {
  data: PipelineCardData;
  selectionMode: boolean;
  selected: boolean;
  onToggleSelect: (applicationId: string) => void;
  onQuickMove: (applicationId: string, toStage: Stage) => void;
  onOpenCandidate: (candidateId: string) => void;
  isOverlay?: boolean;
}

export function CandidateCard({
  data,
  selectionMode,
  selected,
  onToggleSelect,
  onQuickMove,
  onOpenCandidate,
  isOverlay = false,
}: CandidateCardProps) {
  const { application, candidate, daysInStage, shortlistDecision } = data;
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: application.id,
      data: {
        applicationId: application.id,
        fromStage: application.stage,
        candidateName: candidate.fullName,
      },
      disabled: selectionMode || isOverlay,
    });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const allowedTargets = getAllowedTargets(application.stage);
  const eligibleForShortlist = canIncludeInShortlist(application.stage);

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      className={cn(
        "group relative rounded-xl border bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150",
        selected
          ? "border-brand-teal ring-2 ring-brand-teal/25"
          : "border-border/90 hover:-translate-y-[1px] hover:border-slate-300 hover:shadow-[0_6px_16px_-6px_rgba(43,63,150,0.14)]",
        selectionMode && !eligibleForShortlist && "opacity-55",
        isDragging && "opacity-40",
        isOverlay && "rotate-1 cursor-grabbing border-brand-navy shadow-2xl",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {selectionMode ? (
            eligibleForShortlist ? (
              <button
                type="button"
                onClick={() => onToggleSelect(application.id)}
                className="flex w-full items-center gap-2 text-left"
              >
                {selected ? (
                  <CheckSquare className="h-4 w-4 shrink-0 text-brand-teal" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-slate-400" />
                )}
                <span className="truncate text-sm font-semibold text-slate-900">
                  {candidate.fullName}
                </span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-700">
                  {candidate.fullName}
                </span>
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                  Not eligible
                </span>
              </div>
            )
          ) : isOverlay ? (
            <span className="block truncate text-sm font-semibold text-slate-900">
              {candidate.fullName}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onOpenCandidate(candidate.id)}
              className="block max-w-full truncate text-left text-sm font-semibold text-slate-900 hover:text-brand-sky hover:underline"
            >
              {candidate.fullName}
            </button>
          )}
          <p className="mt-0.5 truncate text-xs text-slate-600">
            {candidate.currentRole}
          </p>
        </div>

        {!selectionMode && !isOverlay ? (
          <button
            type="button"
            className="cursor-grab rounded-md p-1 text-slate-400 opacity-75 transition-all hover:bg-slate-100 hover:text-slate-700 group-hover:opacity-100 active:cursor-grabbing"
            aria-label={`Drag ${candidate.fullName}`}
            {...listeners}
            {...attributes}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Meta strip */}
      <div className="font-tabular mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
        <span className="rounded-md bg-slate-100/90 px-1.5 py-0.5 font-semibold text-slate-700">
          {formatExperience(candidate.expMonths)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100/90 px-1.5 py-0.5">
          <Clock className="h-3 w-3 text-slate-400" />
          {daysInStage}d in stage
        </span>
        <span className="truncate text-slate-400">· {candidate.city}</span>
      </div>

      {/* Skills + shortlist decision pill */}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {candidate.skills.slice(0, 2).map((skill) => (
          <span
            key={skill}
            className="rounded-full border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600"
          >
            {skill}
          </span>
        ))}
        {shortlistDecision &&
        shortlistDecision !== "pending" &&
        (application.stage === "client_shortlisted" ||
          application.stage === "rejected") ? (
          <Badge
            variant={shortlistDecision === "accepted" ? "success" : "destructive"}
            className="px-1.5 py-0 text-[10px]"
          >
            Client: {shortlistDecision}
          </Badge>
        ) : null}
        {shortlistDecision === "pending" && application.stage === "submitted" ? (
          <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
            Awaiting client
          </Badge>
        ) : null}
      </div>

      {/* Compact move selector (mobile-friendly & accessible alternative to drag-drop) */}
      {!selectionMode && !isOverlay ? (
        <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-100 pt-2">
          <ArrowRightLeft className="h-3 w-3 shrink-0 text-slate-400" />
          <label className="sr-only" htmlFor={`move-${application.id}`}>
            Move {candidate.fullName} to stage
          </label>
          <Select
            fullWidth
            id={`move-${application.id}`}
            value={application.stage}
            onChange={(e) => onQuickMove(application.id, e.target.value as Stage)}
            className="h-6 rounded border border-slate-200 bg-slate-50 px-1.5 text-[11px] font-medium text-slate-700 focus-within:border-brand-navy focus-within:ring-1 focus-within:ring-brand-navy/30"
            chevronClassName="h-3 w-3"
          >
            {ALL_STAGES.map((stage) => {
              const allowed =
                stage === application.stage || allowedTargets.includes(stage);
              return (
                <option key={stage} value={stage}>
                  {STAGE_META[stage].label}
                  {!allowed ? " (blocked)" : ""}
                </option>
              );
            })}
          </Select>
        </div>
      ) : null}
    </div>
  );
}
