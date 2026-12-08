import { requireUser } from "@/lib/auth";
import { handle, queryFrom } from "@/lib/http";
import { searchAll } from "@/lib/services/search";
import { searchQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const query = searchQuerySchema.parse(queryFrom(req.url));
    return searchAll(user, query.q);
  });
}
