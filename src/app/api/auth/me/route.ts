import { getCurrentUser } from "@/lib/auth";
import { handle } from "@/lib/http";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await getCurrentUser();
    return { user };
  });
}
