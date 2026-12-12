import { requireUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { queryFrom } from "@/lib/http";
import { exportClaimsCsv } from "@/lib/services/claims";
import { claimQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const csv = await exportClaimsCsv(user, claimQuerySchema.parse(queryFrom(req.url)));
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=\"claims.csv\"",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
