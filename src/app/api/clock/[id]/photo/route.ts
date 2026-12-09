import { requireUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/http";
import { readPhoto } from "@/lib/services/clock";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const data = await readPhoto(user, id);
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
