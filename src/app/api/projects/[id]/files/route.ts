import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { fileFromForm } from "@/lib/files/validate";
import { createDocument, listFiles } from "@/lib/services/files";
import { newDocumentFieldsSchema } from "@/lib/validators";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    return { files: await listFiles(user, id) };
  });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const form = await req.formData().catch(() => {
      throw new AppError(400, "The upload could not be read.");
    });
    const fields = newDocumentFieldsSchema.parse({
      category: form.get("category"),
      title: form.get("title") ?? "",
      note: form.get("note") ?? "",
      taskId: form.get("taskId") ?? "",
    });
    const file = await fileFromForm(form);
    if (!file) throw new AppError(400, "Choose a file to upload.");
    return createDocument(user, id, {
      file,
      category: fields.category,
      title: fields.title,
      note: fields.note,
      taskId: fields.taskId,
    });
  });
}
