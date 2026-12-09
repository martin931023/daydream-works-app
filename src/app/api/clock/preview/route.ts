import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { previewClock } from "@/lib/services/clock";
import { clockPreviewSchema } from "@/lib/validators";

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    return previewClock(user, clockPreviewSchema.parse(await readJson(req)));
  });
}
