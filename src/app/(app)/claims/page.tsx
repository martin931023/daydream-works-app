import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ClaimForm, WithdrawButton } from "@/components/claim-form";
import { NameCode, claimActionLabel } from "@/components/display";
import { formatDisplayDate } from "@/lib/dates";
import { activeCodesForClaims } from "@/lib/services/codes";
import { myClaims } from "@/lib/services/claims";

export const metadata = { title: "Claims" };

export default async function ClaimsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const manager = user.role === "ADMIN" || user.role === "PROJECT_MANAGER";
  const [claims, codes] = await Promise.all([myClaims(user), activeCodesForClaims()]);
  return (
    <div>
      <div className="head-row">
        <div>
          <h1>My claims</h1>
          <p className="lede">Submit what you spent on a project. You can change a claim until it is reviewed.</p>
        </div>
        {manager ? <a className="btn btn-secondary" href="/claims/review">Claims review</a> : null}
      </div>
      {manager ? <p><a href="/project-codes">Project codes</a></p> : null}
      <ClaimForm codes={codes} />
      <section className="section" data-testid="my-claims">
        <h2>Your claims</h2>
        {claims.length === 0 ? (
          <div className="empty"><h2>No claims yet</h2><p className="lede">When you submit one, it will show here.</p></div>
        ) : (
          <div className="stack">
            {claims.map((claim) => (
              <article key={claim.id} className="card" data-testid="claim-card">
                <div className="card-top">
                  <h3>{claim.amountLabel}</h3>
                  <span className={`pill pill-claim pill-${claim.status.toLowerCase()}`}>{claim.statusLabel}</span>
                </div>
                <p><NameCode name={claim.projectName} code={claim.projectCode} /></p>
                <p className="meta">{formatDisplayDate(claim.spentOn)} · {claim.categoryLabel}</p>
                {claim.description ? <p>{claim.description}</p> : null}
                {claim.rejectReason ? <p>Reason: {claim.rejectReason}</p> : null}
                {claim.hasReceipt ? <p><a href={`/api/claims/${claim.id}/receipt`}>Receipt</a></p> : null}
                <ul className="audit">
                  {claim.events.map((event) => (
                    <li key={event.id}>{event.at} · {event.actorName} · {claimActionLabel(event.action)}{event.note ? ` · ${event.note}` : ""}</li>
                  ))}
                </ul>
                {claim.status === "SUBMITTED" ? <WithdrawButton id={claim.id} /> : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

