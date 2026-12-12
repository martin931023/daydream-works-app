import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { handle, readJson } from "@/lib/http";
import { fileFromForm } from "@/lib/files/validate";
import { parseRinggit } from "@/lib/money";
import { activeCodesForClaims } from "@/lib/services/codes";
import { createClaim, myClaims } from "@/lib/services/claims";
import { claimFieldsSchema } from "@/lib/validators";

export async function GET(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const [claims, codes] = await Promise.all([myClaims(user), activeCodesForClaims()]);
    return { claims, codes };
  });
}

export async function POST(req: Request) {
  return handle(req, async () => {
    const user = await requireUser();
    const type = req.headers.get("content-type") || "";
    if (!type.includes("multipart/form-data")) {
      const body = claimFieldsSchema.parse(await readJson(req));
      const amountCents = parseRinggit(body.amount);
      if (amountCents === null) throw new AppError(400, "Enter an amount greater than zero, with up to 2 decimals.");
      return createClaim(user, { ...body, amountCents, description: body.description });
    }
    const form = await req.formData();
    const body = claimFieldsSchema.parse({
      projectId: form.get("projectId"),
      spentOn: form.get("spentOn"),
      category: form.get("category"),
      amount: form.get("amount"),
      description: form.get("description") ?? "",
    });
    const amountCents = parseRinggit(body.amount);
    if (amountCents === null) throw new AppError(400, "Enter an amount greater than zero, with up to 2 decimals.");
    const receipt = await fileFromForm(form, "receipt");
    return createClaim(user, { ...body, amountCents, description: body.description, receipt });
  });
}
