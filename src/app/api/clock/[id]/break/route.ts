import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { endBreak, startBreak } from "@/lib/services/clock";
import { clockPointSchema } from "@/lib/validators";
import { z } from "zod";

const schema = clockPointSchema.extend({ action: z.enum(["start", "end"]) });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const input = schema.parse(await readJson(req));
    return input.action === "start" ? startBreak(user, id, input) : endBreak(user, id, input);
  });
}
