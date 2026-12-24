import { prisma } from "../lib/prisma";

export async function createPendingPayment(providerId: number) {
  const provider = await prisma.provider.findUnique({ where: { id: providerId } });
  if (!provider) throw new Error("PROVIDER_NOT_FOUND");
  return prisma.payment.create({ data: { providerId, status: "PENDING" } });
}

export async function applyPaymentEvent(event: { eventId: string; paymentId: string; type: "payment.success" | "payment.failed"; payload: unknown }) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id: event.paymentId } });
    if (!payment) throw new Error("PAYMENT_NOT_FOUND");
    if (payment.status !== "PENDING") throw new Error("PAYMENT_NOT_PENDING");
    await tx.paymentEvent.create({
      data: { eventId: event.eventId, paymentId: event.paymentId, type: event.type, payload: event.payload as object },
    });
    if (event.type === "payment.success") {
      await tx.provider.update({ where: { id: payment.providerId }, data: { subscriptionActive: true, isActive: true, quotaUsed: 0 } });
      return tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCESS" } });
    }
    return tx.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
  });
}
