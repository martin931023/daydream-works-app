import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { correctEntry, entryDetail } from "@/lib/services/clock";
import { correctClockSchema } from "@/lib/validators";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return entryDetail(user, id);
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return correctEntry(user, id, correctClockSchema.parse(await readJson(req)));
  });
}
