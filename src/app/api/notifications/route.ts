import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { listNotifications } from "@/lib/services/notify";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    return { notifications: await listNotifications(user) };
  });
}
