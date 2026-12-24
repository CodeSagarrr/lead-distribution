import { failure, success } from "@/src/lib/api-response";
import { hasTestToolsAccess } from "@/src/lib/auth";
import { retryFailedNotifications } from "@/src/services/notification.service";

export async function POST(request: Request) {
  if (!hasTestToolsAccess(request)) return failure("Unauthorized", 401);
  return success({ retried: await retryFailedNotifications() });
}
