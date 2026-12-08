import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { fileFromForm } from "@/lib/files/validate";
import { addRevision } from "@/lib/services/files";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const form = await req.formData().catch(() => {
      throw new AppError(400, "The upload could not be read.");
    });
    const file = await fileFromForm(form);
    if (!file) throw new AppError(400, "Choose a file to upload.");
    const note = String(form.get("note") ?? "");
    return addRevision(user, id, { file, note });
  });
}
