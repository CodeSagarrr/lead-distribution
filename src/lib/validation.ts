export type LeadInput = {
  customerName: string;
  mobile: string;
  city: string;
  description: string;
  serviceId: number;
};

export function validateLeadInput(value: unknown): LeadInput | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const customerName = typeof input.customerName === "string" ? input.customerName.trim() : "";
  const mobile = typeof input.mobile === "string" ? input.mobile.replace(/\D/g, "") : "";
  const city = typeof input.city === "string" ? input.city.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const serviceId = Number(input.serviceId);
  if (!customerName || !city || !description || !/^\d{10}$/.test(mobile)) return null;
  if (!Number.isInteger(serviceId) || serviceId < 1 || serviceId > 3) return null;
  return { customerName, mobile, city, description, serviceId };
}
