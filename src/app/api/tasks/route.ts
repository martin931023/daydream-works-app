import { requireUser } from "@/lib/auth";
import { handle, queryFrom, readJson } from "@/lib/http";
import { createTask, listTasks } from "@/lib/services/tasks";
import { createTaskSchema, taskQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const query = taskQuerySchema.parse(queryFrom(req.url));
    return listTasks(user, query);
  });
}

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const input = createTaskSchema.parse(await readJson(req));
    return createTask(user, input);
  });
}
