import { requireUser } from "@/lib/auth";
import { handle, queryFrom } from "@/lib/http";
import { hoursSheet } from "@/lib/services/clock";
import { hoursQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    return hoursSheet(user, hoursQuerySchema.parse(queryFrom(req.url)));
  });
}
