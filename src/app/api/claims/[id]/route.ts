import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { handle, readJson } from "@/lib/http";
import { fileFromForm } from "@/lib/files/validate";
import { parseRinggit } from "@/lib/money";
import { getClaim, updateClaim } from "@/lib/services/claims";
import { claimFieldsSchema } from "@/lib/validators";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => getClaim(await requireUser(), (await ctx.params).id));
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const type = req.headers.get("content-type") || "";
    if (type.includes("multipart/form-data")) {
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
      return updateClaim(user, id, { ...body, amountCents, receipt });
    }
    const body = claimFieldsSchema.partial().parse(await readJson(req));
    const amountCents = body.amount === undefined ? undefined : parseRinggit(body.amount);
    if (body.amount !== undefined && amountCents === null) {
      throw new AppError(400, "Enter an amount greater than zero, with up to 2 decimals.");
    }
    return updateClaim(user, id, { ...body, amountCents: amountCents ?? undefined });
  });
}
