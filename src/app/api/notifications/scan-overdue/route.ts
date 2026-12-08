import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { ensureOverdueNotifications } from "@/lib/services/notify";

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    return ensureOverdueNotifications(user);
  });
}
