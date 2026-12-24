import { failure, success } from "@/src/lib/api-response";
import { hasTestToolsAccess } from "@/src/lib/auth";
import { deliverLeadNotifications } from "@/src/services/notification.service";

export async function POST(request: Request) {
  if (!hasTestToolsAccess(request)) return failure("Unauthorized", 401);
  let body: unknown;
  try { body = await request.json(); } catch { return failure("Invalid JSON body", 400); }
  const leadId = body && typeof body === "object" ? (body as Record<string, unknown>).leadId : undefined;
  if (typeof leadId !== "string") return failure("leadId is required", 400);
  return success({ failed: await deliverLeadNotifications(leadId, true) });
}
