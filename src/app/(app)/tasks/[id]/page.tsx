import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Due, StatusPill, When, labelPriority } from "@/components/display";
import { Checklist, TaskActions, TaskEditor } from "@/components/task-forms";
import { orNotFound } from "@/lib/page";
import { getTask } from "@/lib/services/tasks";

export const dynamic = "force-dynamic";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const task = await orNotFound(getTask(user, id));
  const changes =
    task.status === "DOING" && task.history[0]?.kind === "CHANGES_REQUESTED" ? task.history[0].note : null;
  return (
    <div>
      <p><a href={`/projects/${task.project.id}`}>Back to {task.project.name}</a></p>
      <div className="page-head">
        <div>
          <h1>{task.title}</h1>
          <p className="lede">Owner: {task.owner.name}</p>
        </div>
      </div>
      <div className="pills">
        <StatusPill status={task.status} />
        {task.blocked ? <span className="pill pill-blocked">Blocked</span> : null}
        <Due due={task.dueDate} status={task.status} />
        {task.priority === "HIGH" ? <span className="pill">High priority</span> : null}
        {task.reviewRequired ? <span className="pill pill-needs_review">Review required{task.reviewer ? ` · ${task.reviewer.name}` : ""}</span> : null}
      </div>
      {changes ? <div className="callout review"><strong>{changes}</strong></div> : null}
      <div style={{ height: 14 }} />
      <TaskActions
        taskId={task.id}
        status={task.status}
        reviewRequired={task.reviewRequired}
        canUpdate={task.permissions.canUpdate}
        canReview={task.permissions.canReview}
        canResolve={task.permissions.canResolve}
        openBlocker={task.openBlocker}
        taskTitle={task.title}
      />
      {task.description ? (
        <section className="section">
          <h2>Description</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{task.description}</p>
        </section>
      ) : null}
      <Checklist
        taskId={task.id}
        items={task.checklist}
        canToggle={task.permissions.canUpdate || task.permissions.canManage}
      />
      <section className="section">
        <h2>Attachments</h2>
        {task.attachments.length === 0 ? <p className="muted">No files on this task yet.</p> : (
          <div className="stack">
            {task.attachments.map((file) => (
              <div key={file.id}>
                <a href={`/api/revisions/${file.id}`}>{file.originalName}</a>
                <p className="meta">{file.uploadedBy} · <When iso={file.uploadedAt} /></p>
                {file.preview && file.mimeType !== "application/pdf" ? (
                  <img className="thumb" alt={file.originalName} src={`/api/revisions/${file.id}`} />
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="section">
        <h2>Updates</h2>
        {task.history.length === 0 ? (
          <p className="muted">No updates yet. Post one when something changes.</p>
        ) : (
          <div className="history">
            {task.history.map((event) => (
              <article key={event.id} className="history-item" data-testid="task-history">
                <strong>{event.actorName}</strong>
                <p style={{ whiteSpace: "pre-wrap" }}>{event.note}</p>
                <p className="meta"><When iso={event.createdAt} /></p>
                {event.file?.preview && event.file.mimeType !== "application/pdf" ? (
                  <img className="thumb" alt={event.file.originalName} src={`/api/revisions/${event.file.id}`} />
                ) : null}
                {event.file && !event.file.preview ? (
                  <p><a href={`/api/revisions/${event.file.id}`}>{event.file.originalName}</a></p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
      {task.permissions.canManage ? (
        <TaskEditor
          taskId={task.id}
          title={task.title}
          description={task.description}
          ownerId={task.owner.id}
          dueDate={task.dueDate}
          priority={task.priority}
          reviewRequired={task.reviewRequired}
          reviewerId={task.reviewer?.id ?? null}
          people={task.people}
          projectManagerId={task.project.projectManagerId}
        />
      ) : task.priority !== "NORMAL" ? (
        <p className="muted">Priority: {labelPriority(task.priority)}</p>
      ) : null}
    </div>
  );
}
