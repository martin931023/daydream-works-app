import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ReviewButtons } from "@/components/claim-form";
import { NameCode, claimActionLabel, firstParam } from "@/components/display";
import { addMonths, formatDisplayDate, klToday } from "@/lib/dates";
import { CLAIM_STATUSES, CLAIM_STATUS_LABEL } from "@/lib/labels";
import { reviewClaims } from "@/lib/services/claims";
import { listProjectCodes } from "@/lib/services/codes";
import { hourFilterPeople } from "@/lib/services/clock";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthOptions(selected?: string) {
  const options: string[] = [];
  let cursor = `${klToday().slice(0, 7)}-01`;
  for (let index = 0; index < 18; index += 1) {
    options.push(cursor.slice(0, 7));
    cursor = addMonths(cursor, -1);
  }
  if (selected && /^\d{4}-\d{2}$/.test(selected) && !options.includes(selected)) options.push(selected);
  return options;
}

function monthLabel(value: string) {
  const month = Number(value.slice(5, 7));
  return `${MONTH_NAMES[month - 1] ?? value} ${value.slice(0, 4)}`;
}

export const metadata = { title: "Claims review" };

export default async function ClaimsReviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "TEAM_MEMBER") redirect("/claims");
  const sp = await searchParams;
  const projectId = firstParam(sp.projectId);
  const status = firstParam(sp.status);
  const personId = firstParam(sp.personId);
  const month = firstParam(sp.month);
  const [review, codes, people] = await Promise.all([
    reviewClaims(user, { projectId, status, personId, month }),
    listProjectCodes(user),
    hourFilterPeople(user),
  ]);
  const query = new URLSearchParams();
  if (projectId) query.set("projectId", projectId);
  if (status) query.set("status", status);
  if (personId) query.set("personId", personId);
  if (month) query.set("month", month);
  return (
    <div data-testid="claims-review">
      <div className="head-row">
        <div>
          <h1>Claims review</h1>
          <p className="lede">Approve or reject submitted claims. Only a director can mark one paid.</p>
        </div>
        <a className="btn btn-primary" href={`/api/claims/export?${query.toString()}`}>Export CSV</a>
      </div>
      <p><a href="/project-codes">Project codes</a></p>
      <form className="filter-body" action="/claims/review" method="get">
        <label className="field">
          <span>Project code</span>
          <select name="projectId" defaultValue={projectId ?? ""}>
            <option value="">All codes</option>
            {codes.filter((item) => !item.demo).map((item) => (
              <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Status</span>
          <select name="status" defaultValue={status ?? ""}>
            <option value="">Any status</option>
            {CLAIM_STATUSES.map((item) => <option key={item} value={item}>{CLAIM_STATUS_LABEL[item]}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Person</span>
          <select name="personId" defaultValue={personId ?? ""}>
            <option value="">Everyone</option>
            {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Month</span>
          <select name="month" defaultValue={month ?? ""}>
            <option value="">All months</option>
            {monthOptions(month).map((value) => (
              <option key={value} value={value}>{monthLabel(value)}</option>
            ))}
          </select>
        </label>
        <button className="btn btn-secondary" type="submit">Apply</button>
      </form>
      <div className="tiles" data-testid="claim-totals">
        {review.totals.map((item) => (
          <div key={item.code} className="tile t-week">
            <div className="l">{item.code}</div>
            <div className="n rm">{item.amountLabel}</div>
            <div className="s">{item.name}</div>
          </div>
        ))}
        <div className="tile t-over">
          <div className="l">Overall</div>
          <div className="n rm">{review.overallLabel}</div>
        </div>
      </div>
      <div className="stack" style={{ marginTop: 18 }}>
        {review.claims.length === 0 ? <div className="empty"><h2>No claims match</h2><p className="lede">Try another code, person, or month.</p></div> : review.claims.map((claim) => (
          <article key={claim.id} className="card">
            <div className="card-top">
              <h3 className="rm">{claim.amountLabel}</h3>
              <span className={`pill pill-${claim.status.toLowerCase()}`}>{claim.statusLabel}</span>
            </div>
            <p><NameCode name={claim.projectName} code={claim.projectCode} /></p>
            <p className="meta">{claim.personName} · {formatDisplayDate(claim.spentOn)} · {claim.categoryLabel}</p>
            {claim.description ? <p>{claim.description}</p> : null}
            {claim.hasReceipt ? <p><a href={`/api/claims/${claim.id}/receipt`}>Receipt</a></p> : null}
            <ul className="audit">
              {claim.events.map((event) => (
                <li key={event.id}>{event.at} · {event.actorName} · {claimActionLabel(event.action)}{event.note ? ` · ${event.note}` : ""}</li>
              ))}
            </ul>
            <ReviewButtons id={claim.id} status={claim.status} director={user.role === "ADMIN"} />
          </article>
        ))}
      </div>
    </div>
  );
}
