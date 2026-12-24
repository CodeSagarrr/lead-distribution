import { failure, success } from "@/src/lib/api-response";
import { hasTestToolsAccess } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { retryPendingLead } from "@/src/services/lead.service";

export async function POST(request: Request) {
  if (!hasTestToolsAccess(request)) return failure("Unauthorized", 401);
  const pending = await prisma.lead.findMany({ where: { status: "PENDING_ALLOCATION" }, orderBy: { createdAt: "asc" } });
  const results = [];
  for (const lead of pending) results.push(await retryPendingLead(lead.id));
  return success({ attempted: pending.length, results });
}
