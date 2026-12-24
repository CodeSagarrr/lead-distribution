import { prisma } from "../lib/prisma";
import { currentQuotaPeriod, remainingQuota } from "../lib/quota";
import type { LeadInput } from "../lib/validation";
import { deliverLeadNotifications } from "./notification.service";

async function allocateLead(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  leadId: string,
  serviceId: number,
) {
  // Lock all providers for this service before reading quota and rotation state.
  const locked = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT p.id FROM "Provider" p
    JOIN "ProviderService" ps ON ps."providerId" = p.id
    WHERE ps."serviceId" = ${serviceId}
    ORDER BY p.id FOR UPDATE OF p
  `;
  const allProviders = await tx.provider.findMany({
    where: { id: { in: locked.map((row) => row.id) } },
    include: { services: { where: { serviceId } } },
    orderBy: { id: "asc" },
  });
  const period = currentQuotaPeriod();
  const available = allProviders.filter(
    (provider) =>
      provider.isActive &&
      remainingQuota(
        provider.monthlyQuota,
        provider.quotaUsed,
        provider.quotaPeriod,
        period,
      ) > 0,
  );
  const mandatory = available.filter(
    (provider) => provider.services[0]?.isMandatory,
  );
  const requiredMandatory = allProviders.filter(
    (provider) => provider.services[0]?.isMandatory,
  );
  const rotation = await tx.rotationState.findUnique({ where: { serviceId } });
  const candidates = available.filter(
    (provider) => !provider.services[0]?.isMandatory,
  );
  const lastIndex = candidates.findIndex(
    (provider) => provider.id === rotation?.lastProviderId,
  );
  const rotated = [
    ...candidates.slice(lastIndex + 1),
    ...candidates.slice(0, lastIndex + 1),
  ];
  const picked = [...mandatory, ...rotated.slice(0, 3 - mandatory.length)];

  if (mandatory.length !== requiredMandatory.length || picked.length !== 3) {
    const reason = "Not enough active providers with remaining quota";
    return tx.lead.update({
      where: { id: leadId },
      data: { status: "PENDING_ALLOCATION", pendingReason: reason },
      include: { assignments: true },
    });
  }

  for (const provider of picked) {
    const assignment = await tx.leadAssignment.create({
      data: { leadId, providerId: provider.id },
    });
    await tx.notification.create({ data: { assignmentId: assignment.id } });
    await tx.provider.update({
      where: { id: provider.id },
      data: {
        quotaUsed: provider.quotaPeriod === period ? { increment: 1 } : 1,
        quotaPeriod: period,
      },
    });
  }
  const rotatingPicked = picked.filter(
    (provider) => !provider.services[0]?.isMandatory,
  );
  if (rotatingPicked.length) {
    await tx.rotationState.update({
      where: { serviceId },
      data: { lastProviderId: rotatingPicked[rotatingPicked.length - 1].id },
    });
  }
  return tx.lead.update({
    where: { id: leadId },
    data: { status: "ASSIGNED", pendingReason: null },
    include: { assignments: true },
  });
}

export async function createAndAllocateLead(input: LeadInput) {
  const lead = await prisma.$transaction(
    async (tx) => {
      const service = await tx.service.findUnique({
        where: { id: input.serviceId },
      });
      if (!service) throw new Error("SERVICE_NOT_FOUND");
      const created = await tx.lead.create({ data: input });
      return allocateLead(tx, created.id, input.serviceId);
    },
    { maxWait: 60000, timeout: 60000 },
  );
  if (lead.status === "ASSIGNED") await deliverLeadNotifications(lead.id);
  return lead;
}

export async function retryPendingLead(leadId: string) {
  const lead = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.lead.findUnique({ where: { id: leadId } });
      if (!existing || existing.status !== "PENDING_ALLOCATION") return null;
      return allocateLead(tx, existing.id, existing.serviceId);
    },
    { maxWait: 60000, timeout: 60000 },
  );
  if (lead?.status === "ASSIGNED") await deliverLeadNotifications(lead.id);
  return lead;
}
