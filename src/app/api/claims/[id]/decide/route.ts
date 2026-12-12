import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { decideClaim } from "@/lib/services/claims";
import { claimDecisionSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    return decideClaim(user, (await ctx.params).id, claimDecisionSchema.parse(await readJson(req)));
  });
}
