import { timingSafeEqual } from "node:crypto";

export function hasTestToolsAccess(request: Request) {
  const expected = process.env.TEST_TOOLS_SECRET || "";
  const supplied = request.headers.get("x-test-tools-secret") || "";
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length > 0 && suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}
