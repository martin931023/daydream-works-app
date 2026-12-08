import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { resolveBlocker } from "@/lib/services/tasks";
import { resolveBlockerSchema } from "@/lib/validators";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string; blockerId: string }> },
) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id, blockerId } = await ctx.params;
    const input = resolveBlockerSchema.parse(await readJson(req));
    return resolveBlocker(user, id, blockerId, input.note);
  });
}
