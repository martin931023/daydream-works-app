import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { fileFromForm } from "@/lib/files/validate";
import { clockIn, memberProjects, myOpenClock, suggestProject } from "@/lib/services/clock";
import { clockInSchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const [open, suggestion, projects] = await Promise.all([
      myOpenClock(user),
      suggestProject(user),
      memberProjects(user),
    ]);
    return { open, suggestion, projects };
  });
}

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const type = req.headers.get("content-type") || "";
    if (type.includes("multipart/form-data")) {
      const form = await req.formData();
      const input = clockInSchema.parse({
        projectId: form.get("projectId"),
        latitude: num(form.get("latitude")),
        longitude: num(form.get("longitude")),
        locationUnavailable: form.get("locationUnavailable") === "1",
        farReason: String(form.get("farReason") ?? ""),
        note: String(form.get("note") ?? ""),
      });
      const photo = await fileFromForm(form);
      return clockIn(user, { ...input, photo });
    }
    const input = clockInSchema.parse(await readJson(req));
    return clockIn(user, input);
  });
}

function num(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
