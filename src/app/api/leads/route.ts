import { Prisma } from "@/src/generated/prisma/client";
import { failure, success } from "@/src/lib/api-response";
import { validateLeadInput } from "@/src/lib/validation";
import { createAndAllocateLead } from "@/src/services/lead.service";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return failure("Invalid JSON body", 400); }
  const input = validateLeadInput(body);
  if (!input) return failure("Invalid lead details", 400);
  try {
    const lead = await createAndAllocateLead(input);
    return success(lead, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return failure("This mobile number already submitted this service", 409);
    }
    if (error instanceof Error && error.message === "SERVICE_NOT_FOUND") return failure("Service not found", 400);
    return failure("Could not create lead", 500);
  }
}
