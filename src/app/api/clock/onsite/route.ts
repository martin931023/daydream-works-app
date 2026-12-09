import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { whosOnSite } from "@/lib/services/clock";

export async function GET(req: Request) {
  return handle(req, async () => whosOnSite(await requireUser()));
}
