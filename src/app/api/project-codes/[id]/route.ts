import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { updateProjectCode } from "@/lib/services/codes";
import { projectCodeUpdate } from "@/lib/validators";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return updateProjectCode(user, id, projectCodeUpdate.parse(await readJson(req)));
  });
}
