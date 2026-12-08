import { requireUser } from "@/lib/auth";
import { handle, queryFrom } from "@/lib/http";
import { getMyWork } from "@/lib/services/tasks";
import { taskQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const query = taskQuerySchema.parse(queryFrom(req.url));
    return getMyWork(user, query);
  });
}
