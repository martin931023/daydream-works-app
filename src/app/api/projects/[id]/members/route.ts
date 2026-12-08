import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { addMember } from "@/lib/services/projects";
import { memberSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = memberSchema.parse(await readJson(req));
    return addMember(user, id, input.userId);
  });
}
