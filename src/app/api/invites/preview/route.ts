import { handle, queryFrom } from "@/lib/http";
import { previewInvite } from "@/lib/services/accounts";
import { z } from "zod";

export async function GET(req: Request) {
  return handle(req, async () => {
    const query = z.object({ token: z.string().min(20, "This invite link is not valid.") }).parse(queryFrom(req.url));
    return previewInvite(query.token);
  });
}
