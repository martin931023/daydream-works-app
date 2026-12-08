import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { updateProfile } from "@/lib/services/accounts";
import { profileSchema } from "@/lib/validators";

export async function PATCH(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const input = profileSchema.parse(await readJson(req));
    return updateProfile(user, input);
  });
}
