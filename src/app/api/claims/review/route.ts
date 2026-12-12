import { requireUser } from "@/lib/auth";
import { handle, queryFrom } from "@/lib/http";
import { reviewClaims } from "@/lib/services/claims";
import { claimQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => reviewClaims(await requireUser(), claimQuerySchema.parse(queryFrom(req.url))));
}
