import { requireUser } from "@/lib/auth";
import { toErrorResponse, AppError } from "@/lib/errors";
import { assertSameOrigin, handle } from "@/lib/http";
import { fileFromForm } from "@/lib/files/validate";
import { readProjectCover, setProjectCover } from "@/lib/services/projects";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const data = await readProjectCover(user, id);
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const form = await req.formData();
    const file = await fileFromForm(form);
    if (!file) throw new AppError(400, "Choose a cover image.");
    return setProjectCover(user, id, file);
  });
}
