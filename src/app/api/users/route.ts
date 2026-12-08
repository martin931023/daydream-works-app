import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { listDirectory } from "@/lib/services/accounts";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    return { users: await listDirectory(user) };
  });
}
