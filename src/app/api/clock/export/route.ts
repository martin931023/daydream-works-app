import { requireUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { assertSameOrigin, queryFrom } from "@/lib/http";
import { exportCsv } from "@/lib/services/clock";
import { hoursQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const csv = await exportCsv(user, hoursQuerySchema.parse(queryFrom(req.url)));
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=\"hours.csv\"",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
