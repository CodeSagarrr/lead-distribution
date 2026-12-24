import "dotenv/config";
import { prisma } from "../src/lib/prisma";

const currentQuotaPeriod = new Date().toISOString().slice(0, 7);

const services = [
  { id: 1, name: "Service 1" },
  { id: 2, name: "Service 2" },
  { id: 3, name: "Service 3" },
];

const providers = [
  { id: 1, name: "Provider 1" },
  { id: 2, name: "Provider 2" },
  { id: 3, name: "Provider 3" },
  { id: 4, name: "Provider 4" },
  { id: 5, name: "Provider 5" },
  { id: 6, name: "Provider 6" },
  { id: 7, name: "Provider 7" },
  { id: 8, name: "Provider 8" },
];

// Each pair stores a service, provider, and whether that provider is mandatory.
const providerServices = [
  { serviceId: 1, providerId: 1, isMandatory: true },
  { serviceId: 1, providerId: 2, isMandatory: false },
  { serviceId: 1, providerId: 3, isMandatory: false },
  { serviceId: 1, providerId: 4, isMandatory: false },
  { serviceId: 2, providerId: 5, isMandatory: true },
  { serviceId: 2, providerId: 6, isMandatory: false },
  { serviceId: 2, providerId: 7, isMandatory: false },
  { serviceId: 2, providerId: 8, isMandatory: false },
  { serviceId: 3, providerId: 1, isMandatory: true },
  { serviceId: 3, providerId: 4, isMandatory: true },
  { serviceId: 3, providerId: 2, isMandatory: false },
  { serviceId: 3, providerId: 3, isMandatory: false },
  { serviceId: 3, providerId: 5, isMandatory: false },
  { serviceId: 3, providerId: 6, isMandatory: false },
  { serviceId: 3, providerId: 7, isMandatory: false },
  { serviceId: 3, providerId: 8, isMandatory: false },
];

async function main() {
  for (const service of services) {
    await prisma.service.upsert({
      where: { id: service.id },
      update: { name: service.name },
      create: service,
    });
  }

  for (const provider of providers) {
    await prisma.provider.upsert({
      where: { id: provider.id },
      update: { name: provider.name },
      create: {
        ...provider,
        monthlyQuota: 10,
        quotaUsed: 0,
        quotaPeriod: currentQuotaPeriod,
      },
    });
  }

  for (const providerService of providerServices) {
    await prisma.providerService.upsert({
      where: {
        providerId_serviceId: {
          providerId: providerService.providerId,
          serviceId: providerService.serviceId,
        },
      },
      update: { isMandatory: providerService.isMandatory },
      create: providerService,
    });
  }

  // Keep an existing rotation position when the seed is run again.
  for (const service of services) {
    await prisma.rotationState.upsert({
      where: { serviceId: service.id },
      update: {},
      create: { serviceId: service.id },
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
