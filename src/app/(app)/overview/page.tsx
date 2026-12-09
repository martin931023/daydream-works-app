import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Due, StatusPill, When } from "@/components/display";
import { formatDisplayDate } from "@/lib/dates";
import { getOverview } from "@/lib/services/overview";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "TEAM_MEMBER") {
    return (
      <div className="empty">
        <h1>Overview is for project managers and directors</h1>
        <a className="btn btn-primary" href="/">Back to my work</a>
      </div>
    );
  }
  const data = await getOverview(user);
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="lede">
            {user.role === "ADMIN" ? "Everything that needs a person." : "Your projects. What needs a person."}
          </p>
        </div>
      </div>
      <section className="section sec-overdue" data-testid="overview-overdue">
        <h2>Overdue tasks</h2>
        {data.overdue.length === 0 ? <p className="muted">Nothing overdue.</p> : (
          <div className="stack">
            {data.overdue.map((task) => (
              <a key={task.id} className="row" href={`/tasks/${task.id}`}>
                <div>
                  <strong className="title">{task.title}</strong>
                  <p className="meta">{task.project.name} · {task.ownerName}</p>
                </div>
                <div className="row-side">
                  <Due due={task.dueDate} status={task.status} />
                  {task.blocked ? <span className="pill pill-blocked">Blocked</span> : null}
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
      <section className="section sec-blocked" data-testid="overview-blocked">
        <h2>Blocked — help needed</h2>
        {data.blocked.length === 0 ? <p className="muted">Nobody is blocked.</p> : (
          <div className="stack">
            {data.blocked.map((blocker) => (
              <a key={blocker.id} className="card" href={`/tasks/${blocker.task.id}`}>
                <strong className="title">{blocker.task.title}</strong>
                <p>{blocker.reason}</p>
                <p className="meta">
                  {blocker.task.project.name} · {blocker.raisedBy}
                  {blocker.helpFrom ? ` · Who can help: ${blocker.helpFrom}` : ""}
                </p>
              </a>
            ))}
          </div>
        )}
      </section>
      <section className="section sec-review" data-testid="overview-review">
        <h2>Awaiting review</h2>
        {data.awaitingReview.length === 0 ? <p className="muted">Nothing waiting for review.</p> : (
          <div className="stack">
            {data.awaitingReview.map((task) => (
              <a key={task.id} className="row" href={`/tasks/${task.id}`}>
                <div>
                  <strong className="title">{task.title}</strong>
                  <p className="meta">{task.project.name} · {task.ownerName}{task.reviewerName ? ` · Reviewer: ${task.reviewerName}` : ""}</p>
                </div>
                <StatusPill status="NEEDS_REVIEW" />
              </a>
            ))}
          </div>
        )}
      </section>
      <section className="section sec-milestones" data-testid="overview-milestones">
        <h2>Upcoming milestones</h2>
        {data.milestones.length === 0 ? <p className="muted">No milestones in the next 60 days.</p> : (
          <div className="stack">
            {data.milestones.map((milestone) => (
              <a key={milestone.id} className="ms" href={`/projects/${milestone.project.id}?tab=info`}>
                <strong>{milestone.title}</strong>
                <span>{milestone.project.name} · {formatDisplayDate(milestone.date)}</span>
              </a>
            ))}
          </div>
        )}
      </section>
      <section className="section sec-updates" data-testid="overview-updates">
        <h2>Recent team updates</h2>
        {data.updates.length === 0 ? <p className="muted">No updates yet.</p> : (
          <div className="history">
            {data.updates.map((item) => (
              <article key={item.id} className="upd" data-testid="overview-update">
                <p>
                  <a href={item.taskId ? `/tasks/${item.taskId}` : `/projects/${item.project.id}`}>{item.summary}</a>
                </p>
                <p className="meta">{item.project.name} · <When iso={item.createdAt} /></p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
