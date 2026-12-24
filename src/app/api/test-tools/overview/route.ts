import { failure, success } from "@/src/lib/api-response";
import { hasTestToolsAccess } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { currentQuotaPeriod, remainingQuota } from "@/src/lib/quota";

export async function GET(request: Request) {
  if (!hasTestToolsAccess(request)) return failure("Unauthorized", 401);
  const [providers, pendingLeads] = await Promise.all([
    prisma.provider.findMany({ orderBy: { id: "asc" } }),
    prisma.lead.findMany({ where: { status: "PENDING_ALLOCATION" }, include: { service: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const period = currentQuotaPeriod();
  return success({
    providers: providers.map((provider) => ({ id: provider.id, name: provider.name, quotaUsed: provider.quotaPeriod === period ? provider.quotaUsed : 0, monthlyQuota: provider.monthlyQuota, remainingQuota: remainingQuota(provider.monthlyQuota, provider.quotaUsed, provider.quotaPeriod, period) })),
    pendingLeads,
  });
}
