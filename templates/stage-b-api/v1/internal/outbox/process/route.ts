import { NextRequest } from "next/server";
import { apiError, apiJson, parseJsonObject } from "@/lib/server/http";
import { logEvent } from "@/lib/services/logger";
import {
  processOutboxEvents,
  verifyOutboxSecret,
} from "@/lib/services/outbox-processor";

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.OUTBOX_PROCESSOR_SECRET?.trim();
  if (!expectedSecret) {
    return apiError(
      "OUTBOX_PROCESSOR_SECRET is not configured.",
      "CONFIG_ERROR",
      503,
    );
  }

  const provided = req.headers.get("x-outbox-secret");
  if (!verifyOutboxSecret(provided, expectedSecret)) {
    return apiError("Invalid outbox processor secret.", "UNAUTHORIZED", 401);
  }

  const parsed = await parseJsonObject(req);
  const rawLimit =
    parsed.ok && typeof parsed.data.limit === "number"
      ? parsed.data.limit
      : 20;

  try {
    const summary = await processOutboxEvents({ limit: rawLimit });
    logEvent("info", "outbox.batch_processed", { ...summary });
    return apiJson(summary, 200);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Outbox processing failed.";
    logEvent("error", "outbox.batch_failed", { error: message });
    return apiError(message, "OUTBOX_ERROR", 502);
  }
}
