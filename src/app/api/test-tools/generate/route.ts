import { failure, success } from "@/src/lib/api-response";
import { hasTestToolsAccess } from "@/src/lib/auth";
import { createAndAllocateLead } from "@/src/services/lead.service";

export async function POST(request: Request) {
  if (!hasTestToolsAccess(request)) return failure("Unauthorized", 401);
  let body: unknown;
  try { body = await request.json(); } catch { return failure("Invalid JSON body", 400); }
  const count = body && typeof body === "object" ? Number((body as Record<string, unknown>).count) : NaN;
  if (![1, 10, 20].includes(count)) return failure("Count must be 1, 10, or 20", 400);
  const leads = [];
  for (let index = 0; index < count; index += 1) {
    const mobile = String(7000000000 + ((Date.now() + index) % 1000000000));
    leads.push(await createAndAllocateLead({ customerName: `Test Customer ${index + 1}`, mobile, city: "Test City", description: "Generated test enquiry", serviceId: (index % 3) + 1 }));
  }
  return success(leads, 201);
}
