import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Due, Empty, StatusPill, When, firstParam, labelCategory, labelRevision, labelState, labelType } from "@/components/display";
import { formatDisplayDate } from "@/lib/dates";
import { orNotFound } from "@/lib/page";
import { listDirectory } from "@/lib/services/accounts";
import { listFiles } from "@/lib/services/files";
import { claimsTotalForProject } from "@/lib/services/claims";
import { formatRM } from "@/lib/money";
import { getProject, recentActivity } from "@/lib/services/projects";
import { listTasks } from "@/lib/services/tasks";
import { taskQuerySchema } from "@/lib/validators";
import {
  ApproveButton,
  DeleteMilestoneButton,
  CoverForm,
  FileUploadForm,
  MemberControls,
  MilestoneForm,
  NewTaskForm,
  ProjectInfoForm,
  RevisionForm,
} from "@/components/project-forms";
import { labelStatus } from "@/components/display";
import { FILE_CATEGORIES } from "@/lib/labels";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const sp = await searchParams;
  const tab = firstParam(sp.tab) || "tasks";
  const project = await orNotFound(getProject(user, id));
  const claimsCents = await claimsTotalForProject(user, id);
  const people = [
    { id: project.projectManager.id, name: project.projectManager.name },
    ...project.members.filter((member) => member.id !== project.projectManager.id),
  ];
  return (
    <div>
      <p><a href="/projects">Projects</a></p>
      {project.demo ? <p className="demo-flag">Fictional sample project</p> : null}
      <div className="page-head">
        <div>
          <h1>{project.name}{project.code ? <span className="code-mark">{project.code}</span> : null}</h1>
          <p className="lede">
            {labelType(project.type)} · {labelState(project.state)} · Project manager: {project.projectManager.name}
          </p>
          <p>{user.role === "TEAM_MEMBER" ? "Your claims" : "Claims"}: {formatRM(claimsCents)}</p>
        </div>
      </div>
      <div className="tabs">
        {(["tasks", "files", "info"] as const).map((item) => (
          <a key={item} className="tab" href={`/projects/${id}?tab=${item}`} aria-current={tab === item ? "page" : undefined} data-testid={`tab-${item}`}>
            {item === "tasks" ? "Tasks" : item === "files" ? "Files" : "Info"}
          </a>
        ))}
      </div>
      {tab === "files" ? <FilesTab projectId={id} canManage={project.canManage} /> : null}
      {tab === "info" ? <InfoTab project={project} user={user} /> : null}
      {tab !== "files" && tab !== "info" ? (
        <TasksTab projectId={id} canManage={project.canManage} people={people} managerId={project.projectManager.id} sp={sp} user={user} />
      ) : null}
    </div>
  );
}

async function TasksTab({
  projectId,
  canManage,
  people,
  managerId,
  sp,
  user,
}: {
  projectId: string;
  canManage: boolean;
  people: { id: string; name: string }[];
  managerId: string;
  sp: Record<string, string | string[] | undefined>;
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
}) {
  const parsed = taskQuerySchema.safeParse({
    projectId,
    ownerId: firstParam(sp.ownerId),
    status: firstParam(sp.status),
    overdue: firstParam(sp.overdue),
    blocked: firstParam(sp.blocked),
  });
  const query = parsed.success ? parsed.data : { projectId };
  const [{ tasks }, activity] = await Promise.all([
    listTasks(user, query),
    recentActivity(user, projectId),
  ]);
  return (
    <div className="stack">
      {canManage ? <NewTaskForm projectId={projectId} people={people} defaultReviewerId={managerId} /> : null}
      <details className="filters">
        <summary>Filters</summary>
        <form className="filter-body" action={`/projects/${projectId}`} method="get">
          <input type="hidden" name="tab" value="tasks" />
          <label className="field">
            <span>Person</span>
            <select name="ownerId" defaultValue={query.ownerId ?? ""}>
              <option value="">Anyone</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select name="status" defaultValue={query.status ?? ""}>
              <option value="">Any status</option>
              {["TODO", "DOING", "NEEDS_REVIEW", "DONE"].map((status) => (
                <option key={status} value={status}>{labelStatus(status)}</option>
              ))}
            </select>
          </label>
          <label className="check"><input type="checkbox" name="overdue" value="1" defaultChecked={query.overdue === "1"} /><span>Overdue</span></label>
          <label className="check"><input type="checkbox" name="blocked" value="1" defaultChecked={query.blocked === "1"} /><span>Blocked</span></label>
          <button className="btn btn-secondary" type="submit">Apply</button>
          <a className="btn btn-quiet" href={`/projects/${projectId}?tab=tasks`}>Clear</a>
        </form>
      </details>
      {tasks.length === 0 ? (
        <Empty title="No tasks yet" body={canManage ? "Add a task with one owner and a due date." : "Tasks assigned on this project will show up here."} />
      ) : (
        <div className="stack">
          {tasks.map((task) => (
            <a key={task.id} className="row" href={`/tasks/${task.id}`}>
              <div>
                <strong className="title">{task.title}</strong>
                <p className="meta clamp">
                  {task.owner.name}
                  {task.latestUpdate?.note ? ` · ${task.latestUpdate.note}` : ""}
                </p>
              </div>
              <div className="row-side">
                <Due due={task.dueDate} status={task.status} />
                <StatusPill status={task.status} />
                {task.blocked ? <span className="pill pill-blocked">Blocked</span> : null}
              </div>
            </a>
          ))}
        </div>
      )}
      <section className="section" data-testid="project-activity">
        <h2>Recent activity</h2>
        {activity.length === 0 ? <p className="muted">No updates yet.</p> : (
          <div className="history">
            {activity.map((item) => (
              <article key={item.id} className="history-item" data-testid="activity-item">
                <p>{item.summary}</p>
                <p className="meta"><When iso={item.createdAt} /></p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

async function FilesTab({
  projectId,
  canManage,
}: {
  projectId: string;
  canManage: boolean;
}) {
  const user = await mustUser();
  const files = await listFiles(user, projectId);
  const groups = FILE_CATEGORIES.map((category) => ({
    category,
    label: labelCategory(category),
    documents: files.filter((file) => file.category === category),
  })).filter((group) => group.documents.length > 0);
  return (
    <div className="stack">
      <FileUploadForm projectId={projectId} />
      {groups.length === 0 ? <Empty title="No files yet" body="Upload drawings, references, production files, or site photos." /> : null}
      {groups.map((group) => (
        <section key={group.category} className="section">
          <h2>{group.label}</h2>
          <div className="stack">
            {group.documents.map((document) => (
              <article key={document.id} className="file-card">
                <h3>{document.title}</h3>
                {document.currentProduction ? (
                  <div className="production" data-testid="current-production">
                    <strong>Approved for production · Rev {document.currentProduction.revisionNumber}</strong>
                    <p>
                      {document.currentProduction.originalName}
                      {document.currentProduction.approvedBy ? ` · Approved by ${document.currentProduction.approvedBy}` : ""}
                      {document.currentProduction.approvedAt ? ` · ` : ""}
                      {document.currentProduction.approvedAt ? <When iso={document.currentProduction.approvedAt} /> : null}
                    </p>
                    <Preview revision={document.currentProduction} />
                  </div>
                ) : (
                  <p className="muted">No revision is approved for production yet.</p>
                )}
                <div>
                  {document.revisions.map((revision) => (
                    <div key={revision.id} className="revision" data-testid="file-revision" data-revision={revision.revisionNumber} data-state={revision.state}>
                      <div className="spread">
                        <div>
                          <strong>Rev {revision.revisionNumber}</strong> · {revision.originalName}
                          <p className="meta">
                            <span data-testid="revision-state">{labelRevision(revision.state)}</span>
                            {" · "}
                            {revision.uploadedBy} · <When iso={revision.uploadedAt} />
                            {revision.note ? ` · ${revision.note}` : ""}
                          </p>
                        </div>
                        <a href={`/api/revisions/${revision.id}`}>Download</a>
                      </div>
                      {revision.state !== "APPROVED" && revision.preview && revision.mimeType !== "application/pdf" ? (
                        <img className="thumb" alt="" src={`/api/revisions/${revision.id}`} />
                      ) : null}
                      {canManage && revision.state === "WORKING" ? <ApproveButton revisionId={revision.id} /> : null}
                    </div>
                  ))}
                </div>
                <RevisionForm documentId={document.id} />
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Preview({
  revision,
}: {
  revision: { id: string; mimeType: string; originalName: string; preview: boolean };
}) {
  if (!revision.preview) return null;
  if (revision.mimeType === "application/pdf") {
    return <iframe className="pdf-frame" title={revision.originalName} src={`/api/revisions/${revision.id}`} />;
  }
  return <img className="thumb" alt={revision.originalName} src={`/api/revisions/${revision.id}`} />;
}

async function mustUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

async function InfoTab({
  project,
  user,
}: {
  project: Awaited<ReturnType<typeof getProject>>;
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
}) {
  const directory = project.canManage ? await listDirectory(user) : [];
  const memberIds = new Set(project.members.map((member) => member.id));
  const candidates = directory.filter((person) => person.id !== project.projectManager.id && !memberIds.has(person.id));
  const managers = directory.filter((person) => person.role === "ADMIN" || person.role === "PROJECT_MANAGER");
  if (!managers.some((person) => person.id === project.projectManager.id)) {
    managers.unshift({
      id: project.projectManager.id,
      name: project.projectManager.name,
      email: project.projectManager.email,
      role: "PROJECT_MANAGER",
    });
  }
  return (
    <div className="stack">
      <section className="panel">
        <h2>Brief</h2>
        <p>{project.brief || "No brief yet."}</p>
        <p className="meta">Client: {project.clientName || "Not set"}</p>
        <p className="meta">Site: {project.siteAddress || "Not set"}</p>
        <p className="meta">Code: {project.code || "Not set"}</p>
        <p className="meta">
          Target completion: {project.targetCompletionDate ? formatDisplayDate(project.targetCompletionDate) : "Not set"}
        </p>
      </section>
      <section className="panel">
        <h2>Team</h2>
        <p><strong>Project manager:</strong> {project.projectManager.name}</p>
        {project.members.length === 0 ? <p className="muted">No other team members yet.</p> : (
          <ul>
            {project.members.map((member) => (
              <li key={member.id}>{member.name}</li>
            ))}
          </ul>
        )}
      </section>
      {project.canManage ? (
        <MemberControls projectId={project.id} members={project.members} candidates={candidates} />
      ) : null}
      <section className="panel">
        <h2>Milestones</h2>
        {project.milestones.length === 0 ? <p className="muted">No milestones yet.</p> : (
          <ul className="people">
            {project.milestones.map((milestone) => (
              <li key={milestone.id} className="person">
                <span>{milestone.title} · {formatDisplayDate(milestone.date)}</span>
                {project.canManage ? <DeleteMilestoneButton id={milestone.id} /> : null}
              </li>
            ))}
          </ul>
        )}
        {project.canManage ? <MilestoneForm projectId={project.id} /> : null}
      </section>
      {project.canManage ? (
        <>
          <ProjectInfoForm
            project={{ ...project, projectManagerId: project.projectManager.id }}
            managers={managers}
            canChangeManager={user.role === "ADMIN"}
          />
          <CoverForm projectId={project.id} />
        </>
      ) : null}
    </div>
  );
}
