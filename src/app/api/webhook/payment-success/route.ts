import { createHmac, timingSafeEqual } from "node:crypto";
import { Prisma } from "@/src/generated/prisma/client";
import { failure, success } from "@/src/lib/api-response";
import { applyPaymentEvent } from "@/src/services/payment.service";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature") || "";
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) return failure("Webhook is not configured", 500);
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const suppliedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    return failure("Invalid signature", 401);
  }
  let body: unknown;
  try { body = JSON.parse(rawBody); } catch { return failure("Invalid JSON body", 400); }
  if (!body || typeof body !== "object") return failure("Invalid event", 400);
  const input = body as Record<string, unknown>;
  if (typeof input.eventId !== "string" || typeof input.paymentId !== "string" ||
      (input.type !== "payment.success" && input.type !== "payment.failed")) return failure("Invalid event", 400);
  try {
    const payment = await applyPaymentEvent({ eventId: input.eventId, paymentId: input.paymentId, type: input.type, payload: body });
    return success(payment);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return failure("Duplicate event", 409);
    if (error instanceof Error && error.message === "PAYMENT_NOT_FOUND") return failure("Payment not found", 404);
    if (error instanceof Error && error.message === "PAYMENT_NOT_PENDING") return failure("Payment is not pending", 409);
    return failure("Could not process payment event", 500);
  }
}
