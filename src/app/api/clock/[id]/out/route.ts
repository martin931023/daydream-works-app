import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { clockOut } from "@/lib/services/clock";
import { clockPointSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return clockOut(user, id, clockPointSchema.parse(await readJson(req)));
  });
}
