import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { createLeave } from "@/lib/services/schedule";
import { createLeaveSchema } from "@/lib/validators";

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const input = createLeaveSchema.parse(await readJson(req));
    return createLeave(user, input);
  });
}
