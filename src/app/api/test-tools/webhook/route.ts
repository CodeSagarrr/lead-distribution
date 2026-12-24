import { createHmac } from "node:crypto";
import { failure, success } from "@/src/lib/api-response";
import { hasTestToolsAccess } from "@/src/lib/auth";
import { POST as paymentWebhook } from "@/src/app/api/webhook/payment-success/route";

export async function POST(request: Request) {
  if (!hasTestToolsAccess(request)) return failure("Unauthorized", 401);
  let body: unknown;
  try { body = await request.json(); } catch { return failure("Invalid JSON body", 400); }
  if (!body || typeof body !== "object") return failure("Invalid request", 400);
  const input = body as Record<string, unknown>;
  if (typeof input.paymentId !== "string" || !["success", "failed", "duplicate", "invalid-signature"].includes(String(input.scenario))) return failure("Invalid request", 400);
  const secret = process.env.WEBHOOK_SECRET || "";
  const eventId = typeof input.eventId === "string" ? input.eventId : `test-${Date.now()}`;
  const raw = JSON.stringify({ eventId, paymentId: input.paymentId, type: input.scenario === "failed" ? "payment.failed" : "payment.success" });
  const signature = input.scenario === "invalid-signature" ? "invalid" : createHmac("sha256", secret).update(raw).digest("hex");
  const call = () => paymentWebhook(new Request("http://local/api/webhook/payment-success", {
    method: "POST", headers: { "content-type": "application/json", "x-webhook-signature": signature }, body: raw,
  }));
  const first = await call();
  const firstBody = await first.json();
  if (input.scenario !== "duplicate") return success({ status: first.status, response: firstBody });
  const second = await call();
  return success({ firstStatus: first.status, secondStatus: second.status });
}
