import { prisma } from "../lib/prisma";

export async function deliverLeadNotifications(leadId: string, simulateFailure = false) {
  const rows = await prisma.notification.findMany({ where: { assignment: { leadId } } });
  for (const notification of rows) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: {
        status: simulateFailure ? "FAILED" : "SENT",
        attempts: { increment: 1 },
        lastError: simulateFailure ? "Simulated email delivery failure" : null,
      },
    });
  }
  return rows.length;
}

export async function retryFailedNotifications() {
  const failed = await prisma.notification.findMany({ where: { status: "FAILED" }, include: { assignment: true } });
  for (const notification of failed) {
    // Retry changes the existing row so assignments are never duplicated.
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: "SENT", attempts: { increment: 1 }, lastError: null },
    });
  }
  return failed.length;
}
