export function currentQuotaPeriod(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function remainingQuota(monthlyQuota: number, quotaUsed: number, quotaPeriod: string, period = currentQuotaPeriod()) {
  const used = quotaPeriod === period ? quotaUsed : 0;
  return Math.max(0, monthlyQuota - used);
}
