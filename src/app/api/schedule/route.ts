import { requireUser } from "@/lib/auth";
import { handle, queryFrom } from "@/lib/http";
import { getSchedule } from "@/lib/services/schedule";
import { scheduleQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const query = scheduleQuerySchema.parse(queryFrom(req.url));
    return getSchedule(user, query);
  });
}
