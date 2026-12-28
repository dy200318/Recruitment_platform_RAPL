import { describe, expect, it } from "vitest";
import {
  ALL_STAGES,
  ALLOWED_TRANSITIONS,
  canIncludeInShortlist,
  canMoveStage,
  getAllowedTargets,
  getStageMoveError,
  isActiveStage,
  isStage,
} from "@/lib/rules/stages";

describe("lib/rules/stages", () => {
  it("recognizes valid stages and rejects unknown ones", () => {
    for (const stage of ALL_STAGES) {
      expect(isStage(stage)).toBe(true);
    }
    expect(isStage("unknown_stage")).toBe(false);
    expect(isStage("")).toBe(false);
  });

  it("allows sequential forward progression through the full pipeline", () => {
    expect(canMoveStage("sourced", "screened")).toBe(true);
    expect(canMoveStage("screened", "submitted")).toBe(true);
    expect(canMoveStage("submitted", "client_shortlisted")).toBe(true);
    expect(canMoveStage("client_shortlisted", "interview")).toBe(true);
    expect(canMoveStage("interview", "offer")).toBe(true);
    expect(canMoveStage("offer", "joined")).toBe(true);
  });

  it("allows stepping back one stage before offer, but blocks moving offer back to interview", () => {
    expect(canMoveStage("screened", "sourced")).toBe(true);
    expect(canMoveStage("submitted", "screened")).toBe(true);
    expect(canMoveStage("client_shortlisted", "submitted")).toBe(true);
    expect(canMoveStage("interview", "client_shortlisted")).toBe(true);
    expect(canMoveStage("offer", "interview")).toBe(false);
    expect(getStageMoveError("offer", "interview")).toContain("Move blocked");
  });

  it("allows moving any active stage to rejected or withdrawn", () => {
    for (const stage of ALL_STAGES) {
      if (isActiveStage(stage)) {
        expect(canMoveStage(stage, "rejected")).toBe(true);
        expect(canMoveStage(stage, "withdrawn")).toBe(true);
      }
    }
  });

  it("blocks skipping stages forward", () => {
    expect(canMoveStage("sourced", "submitted")).toBe(false);
    expect(canMoveStage("sourced", "offer")).toBe(false);
    expect(canMoveStage("screened", "interview")).toBe(false);
    expect(canMoveStage("screened", "joined")).toBe(false);
    expect(canMoveStage("submitted", "offer")).toBe(false);
    expect(canMoveStage("client_shortlisted", "joined")).toBe(false);
  });

  it("treats joined as a terminal stage with no outgoing transitions", () => {
    expect(getAllowedTargets("joined")).toEqual([]);
    for (const target of ALL_STAGES) {
      if (target === "joined") {
        expect(canMoveStage("joined", target)).toBe(true);
      } else {
        expect(canMoveStage("joined", target)).toBe(false);
        expect(getStageMoveError("joined", target)).toContain("final stage");
      }
    }
  });

  it("only allows reopening rejected or withdrawn candidates to sourced or screened", () => {
    expect(ALLOWED_TRANSITIONS.rejected).toEqual(["sourced", "screened"]);
    expect(ALLOWED_TRANSITIONS.withdrawn).toEqual(["sourced", "screened"]);
    expect(canMoveStage("rejected", "screened")).toBe(true);
    expect(canMoveStage("rejected", "offer")).toBe(false);
    expect(canMoveStage("withdrawn", "interview")).toBe(false);
    expect(getStageMoveError("rejected", "offer")).toContain("Reopen to Sourced or Screened");
  });

  it("returns null error for allowed moves and same-stage drops", () => {
    expect(getStageMoveError("screened", "submitted")).toBeNull();
    expect(getStageMoveError("interview", "interview")).toBeNull();
  });

  it("returns clear human-readable error message listing allowed next stages", () => {
    const err = getStageMoveError("sourced", "offer");
    expect(err).not.toBeNull();
    expect(err).toContain("Move blocked");
    expect(err).toContain("Screened");
    expect(err).toContain("Rejected");
  });

  it("allows only screened and submitted candidates in client review shortlists", () => {
    expect(canIncludeInShortlist("screened")).toBe(true);
    expect(canIncludeInShortlist("submitted")).toBe(true);

    const blocked: readonly string[] = [
      "sourced",
      "client_shortlisted",
      "interview",
      "offer",
      "joined",
      "rejected",
      "withdrawn",
    ];
    for (const stage of blocked) {
      expect(canIncludeInShortlist(stage as (typeof ALL_STAGES)[number])).toBe(
        false,
      );
    }
  });
});
