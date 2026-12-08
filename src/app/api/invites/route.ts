import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { createInvite } from "@/lib/services/accounts";
import { inviteSchema } from "@/lib/validators";

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const input = inviteSchema.parse(await readJson(req));
    return createInvite(user, input);
  });
}
