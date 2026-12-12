import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { withdrawClaim } from "@/lib/services/claims";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => withdrawClaim(await requireUser(), (await ctx.params).id));
}
