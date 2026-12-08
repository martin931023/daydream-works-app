import { AcceptInviteForm } from "@/components/account-forms";
import { labelRole } from "@/components/display";
import { previewInvite } from "@/lib/services/accounts";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let invite: Awaited<ReturnType<typeof previewInvite>> | null = null;
  let invalid = false;
  try {
    invite = await previewInvite(token);
  } catch (error) {
    if (error instanceof AppError) invalid = true;
    else throw error;
  }
  return (
    <div className="login-wrap">
      <div className="login-card">
        <p className="muted">Daydream Works</p>
        <h1>Create your account</h1>
        {invalid || !invite ? (
          <p>This invite link is no longer valid. Ask a director for a new one.</p>
        ) : (
          <>
            <p className="lede">
              {invite.name} · {invite.email} · {labelRole(invite.role)}
            </p>
            <AcceptInviteForm token={token} />
          </>
        )}
      </div>
    </div>
  );
}
