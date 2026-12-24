import "dotenv/config";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { prisma } from "../src/lib/prisma";

const base = "http://localhost:3000";
const toolSecret = process.env.TEST_TOOLS_SECRET || "";
const webhookSecret = process.env.WEBHOOK_SECRET || "";
const tests: Array<{ name: string; run: () => Promise<void> }> = [];

function test(name: string, run: () => Promise<void>) { tests.push({ name, run }); }
async function json(response: Response) { return response.json() as Promise<any>; }
async function post(path: string, body: unknown, secret = false) {
  return fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(secret ? { "x-test-tools-secret": toolSecret } : {}) }, body: JSON.stringify(body) });
}
async function lead(serviceId: number, mobile: string) {
  return post("/api/leads", { customerName: "API Test", mobile, city: "Test City", description: "Phase 1 test lead", serviceId });
}
async function reset() {
  const period = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  await prisma.$transaction(async (tx) => {
    await tx.paymentEvent.deleteMany(); await tx.payment.deleteMany();
    await tx.notification.deleteMany(); await tx.leadAssignment.deleteMany(); await tx.lead.deleteMany();
    await tx.provider.updateMany({ data: { quotaUsed: 0, quotaPeriod: period, subscriptionActive: false, isActive: true } });
    await tx.rotationState.updateMany({ data: { lastProviderId: null } });
  });
}
function tools(path: string, body: unknown) { return post(path, body, true); }

// The first API lead for each service must contain its mandatory providers.
test("service assignments and fair rotation", async () => {
  await reset();
  const expected: Record<number, number[]> = { 1: [1, 2, 3], 2: [5, 6, 7], 3: [1, 2, 4] };
  for (const serviceId of [1, 2, 3]) {
    const response = await lead(serviceId, `810000000${serviceId}`);
    assert.equal(response.status, 201);
    const result = await json(response);
    assert.equal(result.data.assignments.length, 3);
    assert.deepEqual(result.data.assignments.map((a: { providerId: number }) => a.providerId).sort((a: number, b: number) => a - b), expected[serviceId].slice().sort((a, b) => a - b));
  }
  await reset();
  const rotating: number[][] = [];
  for (let i = 0; i < 3; i += 1) {
    const response = await lead(1, `811000000${i}`);
    const result = await json(response); rotating.push(result.data.assignments.map((a: { providerId: number }) => a.providerId).filter((id: number) => id !== 1));
  }
  const counts = [2, 3, 4].map((id) => rotating.flat().filter((value) => value === id).length);
  assert.deepEqual(counts, [2, 2, 2]);
});

test("duplicate lead, different service, and invalid input", async () => {
  await reset();
  assert.equal((await lead(1, "8120000000")).status, 201);
  assert.equal((await lead(1, "8120000000")).status, 409);
  assert.equal((await lead(2, "8120000000")).status, 201);
  assert.equal((await post("/api/leads", { mobile: "123", serviceId: 99 })).status, 400);
});

test("11th service 1 lead stays pending without assignments", async () => {
  await reset();
  for (let i = 0; i < 10; i += 1) assert.equal((await lead(1, `81300000${String(i).padStart(2, "00")}`)).status, 201);
  const response = await lead(1, "8130000099");
  const result = await json(response);
  assert.equal(result.data.status, "PENDING_ALLOCATION");
  assert.equal(result.data.assignments.length, 0);
  assert.ok(result.data.pendingReason);
});

test("dashboard search, service filter, and pagination", async () => {
  await reset();
  await lead(2, "8140000000");
  const response = await fetch(`${base}/api/dashboard?serviceId=2&search=API%20Test&page=1&pageSize=1`);
  const result = await json(response);
  assert.equal(response.status, 200); assert.equal(result.data.total, 1); assert.equal(result.data.leads.length, 1);
  assert.equal(result.data.providers.length, 8);
});

test("subscribe, webhook success/failure, invalid signature, and duplicate event", async () => {
  await reset();
  await lead(1, "8150000000");
  const created = await json(await post("/api/subscribe", { providerId: 1 }));
  assert.equal(created.data.status, "PENDING");
  const successBody = JSON.stringify({ eventId: "phase1-success", paymentId: created.data.id, type: "payment.success" });
  const successSignature = createHmac("sha256", webhookSecret).update(successBody).digest("hex");
  const successResponse = await fetch(`${base}/api/webhook/payment-success`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-signature": successSignature }, body: successBody });
  assert.equal(successResponse.status, 200);
  assert.equal((await prisma.provider.findUniqueOrThrow({ where: { id: 1 } })).quotaUsed, 0);

  const failed = await json(await post("/api/subscribe", { providerId: 2 }));
  await lead(1, "8150000001");
  const before = (await prisma.provider.findUniqueOrThrow({ where: { id: 2 } })).quotaUsed;
  const failedBody = JSON.stringify({ eventId: "phase1-failed", paymentId: failed.data.id, type: "payment.failed" });
  const failedSignature = createHmac("sha256", webhookSecret).update(failedBody).digest("hex").toUpperCase();
  assert.equal((await fetch(`${base}/api/webhook/payment-success`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-signature": failedSignature }, body: failedBody })).status, 401);
  const validSignature = createHmac("sha256", webhookSecret).update(failedBody).digest("hex");
  assert.equal((await fetch(`${base}/api/webhook/payment-success`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-signature": validSignature }, body: failedBody })).status, 200);
  assert.equal((await prisma.provider.findUniqueOrThrow({ where: { id: 2 } })).quotaUsed, before);
  assert.equal((await fetch(`${base}/api/webhook/payment-success`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-signature": validSignature }, body: failedBody })).status, 409);
});

test("failed notification can be retried", async () => {
  await reset();
  const created = await json(await lead(1, "8160000000"));
  assert.equal(created.data.status, "ASSIGNED");
  assert.equal((await tools("/api/test-tools/notifications/fail", { leadId: created.data.id })).status, 200);
  assert.equal(await prisma.notification.count({ where: { status: "FAILED" } }), 3);
  const retry = await json(await tools("/api/test-tools/retry-notifications", {}));
  assert.equal(retry.data.retried, 3);
  assert.equal(await prisma.notification.count({ where: { status: "SENT" } }), 3);
});

test("test tools authorization and generation counts", async () => {
  await reset();
  assert.equal((await fetch(`${base}/api/test-tools/overview`)).status, 401);
  assert.equal((await fetch(`${base}/api/test-tools/overview`, { headers: { "x-test-tools-secret": toolSecret } })).status, 200);
  for (const count of [1, 10, 20]) {
    await reset();
    const response = await tools("/api/test-tools/generate", { count });
    assert.equal(response.status, 201);
    assert.equal((await prisma.lead.count()), count);
  }
  await reset();
  const pending = [];
  for (let i = 0; i < 11; i += 1) pending.push(await lead(1, `81700000${String(i).padStart(2, "00")}`));
  assert.equal((await tools("/api/test-tools/retry-allocation", {})).status, 200);
});

test("20 simultaneous service 1 leads have no partial or over-quota assignments", async () => {
  await reset();
  const started = Date.now();
  const responses = await Promise.all(Array.from({ length: 20 }, (_, i) => lead(1, `81800000${String(i).padStart(2, "00")}`)));
  const elapsed = Date.now() - started;
  assert.ok(responses.every((response) => response.status === 201), `HTTP failures: ${responses.map((r) => r.status).join(",")}`);
  const results = await Promise.all(responses.map(json));
  assert.equal(results.filter((item) => item.data.status === "ASSIGNED").length, 10);
  assert.equal(results.filter((item) => item.data.status === "PENDING_ALLOCATION").length, 10);
  assert.ok(results.every((item) => item.data.assignments.length === (item.data.status === "ASSIGNED" ? 3 : 0)));
  assert.equal(await prisma.leadAssignment.count(), 30);
  assert.equal(await prisma.leadAssignment.groupBy({ by: ["leadId", "providerId"], _count: true }).then((rows) => rows.some((row) => row._count > 1)), false);
  assert.equal(await prisma.provider.findFirst({ where: { quotaUsed: { gt: 10 } } }), null);
  assert.ok(elapsed < 60000, `requests took ${elapsed}ms`);
});

async function main() {
  if (process.argv[2] === "persist-start") {
    await reset();
    const response = await lead(1, "8190000000");
    assert.equal(response.status, 201);
    console.log("PASS restart stage 1 saved the first lead");
    await prisma.$disconnect();
    return;
  }
  if (process.argv[2] === "persist-finish") {
    const response = await lead(1, "8190000001");
    assert.equal(response.status, 201);
    const result = await json(response);
    assert.deepEqual(result.data.assignments.map((a: { providerId: number }) => a.providerId).sort((a: number, b: number) => a - b), [1, 2, 4]);
    assert.equal(await prisma.lead.count(), 2);
    console.log("PASS restart preserved data and rotation");
    await reset();
    await prisma.$disconnect();
    return;
  }
  let failures = 0;
  for (const item of tests) {
    try { await item.run(); console.log(`PASS ${item.name}`); }
    catch (error) { failures += 1; console.log(`FAIL ${item.name}: ${error instanceof Error ? error.message : "unknown error"}`); }
  }
  await reset();
  await prisma.$disconnect();
  console.log(`RESULT ${tests.length - failures} passed, ${failures} failed`);
  if (failures) process.exitCode = 1;
}
void main();




