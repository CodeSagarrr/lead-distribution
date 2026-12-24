import { failure, success } from "@/src/lib/api-response";
import { createPendingPayment } from "@/src/services/payment.service";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return failure("Invalid JSON body", 400); }
  const providerId = body && typeof body === "object" ? Number((body as Record<string, unknown>).providerId) : NaN;
  if (!Number.isInteger(providerId) || providerId < 1) return failure("Invalid providerId", 400);
  try {
    return success(await createPendingPayment(providerId), 201);
  } catch (error) {
    if (error instanceof Error && error.message === "PROVIDER_NOT_FOUND") return failure("Provider not found", 404);
    return failure("Could not create payment", 500);
  }
}
