import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { deleteLeave, updateLeave } from "@/lib/services/schedule";
import { updateLeaveSchema } from "@/lib/validators";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = updateLeaveSchema.parse(await readJson(req));
    return updateLeave(user, id, input);
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return deleteLeave(user, id);
  });
}
