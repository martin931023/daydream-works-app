import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getOverview } from "@/lib/services/overview";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    return getOverview(user);
  });
}
