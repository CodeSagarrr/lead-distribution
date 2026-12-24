import { failure, success } from "@/src/lib/api-response";
import { currentQuotaPeriod, remainingQuota } from "@/src/lib/quota";
import { prisma } from "@/src/lib/prisma";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") || 20)));
  const search = url.searchParams.get("search")?.trim() || "";
  const serviceText = url.searchParams.get("serviceId");
  const serviceId = serviceText ? Number(serviceText) : undefined;
  if (!Number.isInteger(page) || !Number.isInteger(pageSize) || (serviceId !== undefined && !Number.isInteger(serviceId))) {
    return failure("Invalid pagination or service filter", 400);
  }
  try {
    const where = {
      ...(serviceId ? { serviceId } : {}),
      ...(search ? { OR: [
        { customerName: { contains: search, mode: "insensitive" as const } },
        { mobile: { contains: search } },
        { city: { contains: search, mode: "insensitive" as const } },
      ] } : {}),
    };
    const [leads, total, providers] = await Promise.all([
      prisma.lead.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize,
        include: { service: true, assignments: { include: { provider: true } } } }),
      prisma.lead.count({ where }),
      prisma.provider.findMany({ orderBy: { id: "asc" }, include: {
        services: { include: { service: true } },
        assignments: { orderBy: { createdAt: "desc" }, include: { lead: { include: { service: true } } } },
      } }),
    ]);
    const period = currentQuotaPeriod();
    return success({
      page, pageSize, total,
      providers: providers.map((provider) => ({
        id: provider.id, name: provider.name,
        services: provider.services.map((link) => link.service),
        monthlyQuota: provider.monthlyQuota,
        totalLeads: provider.assignments.length,
        remainingQuota: remainingQuota(provider.monthlyQuota, provider.quotaUsed, provider.quotaPeriod, period),
        leads: provider.assignments.slice((page - 1) * pageSize, page * pageSize).map(({ lead }) => ({
          id: lead.id, customerName: lead.customerName, mobile: lead.mobile, city: lead.city,
          service: lead.service.name, description: lead.description, date: lead.createdAt,
        })),
      })),
      leads: leads.map((lead) => ({ ...lead, service: lead.service.name })),
    });
  } catch {
    return failure("Could not load dashboard", 500);
  }
}
