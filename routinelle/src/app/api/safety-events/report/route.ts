import * as Sentry from "@sentry/nextjs";

import { apiError, apiOk } from "@/lib/api/response";
import { buildAnalyticsEvent } from "@/lib/analytics/events";
import { rateLimitResponse } from "@/lib/rate-limit";
import { logSafetyEvent, trackAnalyticsEvent } from "@/lib/supabase/routine-actions";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Only UUID-shaped ids go to FK columns, so a bad id can't sink the safety log. */
function fkId(value: unknown) {
  return typeof value === "string" && uuidPattern.test(value) ? value : null;
}

export async function POST(request: Request) {
  const rateLimited = await rateLimitResponse(request, "safety-events-report");

  if (rateLimited) {
    return rateLimited;
  }

  let body: Record<string, unknown>;

  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return apiError("validation", "Request body must be valid JSON.", 400);
  }

  if (!hasEnvVars) {
    return apiOk({ logged: false });
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub ?? null;
    const rawRoutineId = typeof body.routineId === "string" ? body.routineId.slice(0, 80) : null;
    const routineId = fkId(rawRoutineId);

    // Critical path: if this insert fails we return 500 (caught below).
    await logSafetyEvent(supabase, {
      userId,
      routineId,
      productId: fkId(body.productId),
      category: typeof body.category === "string" ? body.category : "safety_report",
      severity: body.severity === "high" || body.severity === "medium" ? body.severity : "low",
      context: { routineId: rawRoutineId },
    });
    // Best-effort: analytics must never fail a logged safety event.
    await trackAnalyticsEvent(
      supabase,
      userId,
      buildAnalyticsEvent("safety.professional_care_triggered", {
        routineId,
      }),
    ).catch(() => undefined);

    return apiOk({ logged: true });
  } catch (error) {
    Sentry.captureException(error);
    return apiError("system-error", "Safety event could not be logged.", 500);
  }
}
