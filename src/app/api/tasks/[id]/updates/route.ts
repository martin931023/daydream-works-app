import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { fileFromForm } from "@/lib/files/validate";
import { postProgress } from "@/lib/services/tasks";
import { progressFieldsSchema } from "@/lib/validators";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const form = await req.formData().catch(() => {
      throw new AppError(400, "The update could not be read.");
    });
    const fields = progressFieldsSchema.parse({
      note: form.get("note") ?? "",
      status: form.get("status") ?? "",
    });
    const file = await fileFromForm(form);
    return postProgress(user, id, {
      note: fields.note,
      status: fields.status || null,
      file,
    });
  });
}
