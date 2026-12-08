import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Due, Empty, StatusPill, firstParam } from "@/components/display";
import { listProjects } from "@/lib/services/projects";
import { getMyWork } from "@/lib/services/tasks";
import { taskQuerySchema } from "@/lib/validators";
import { labelStatus } from "@/components/display";

export const metadata = { title: "My Work" };

export default async function MyWorkPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const parsed = taskQuerySchema.safeParse({
    projectId: firstParam(sp.projectId),
    status: firstParam(sp.status),
    overdue: firstParam(sp.overdue),
    blocked: firstParam(sp.blocked),
  });
  const query = parsed.success ? parsed.data : {};
  const [work, projects] = await Promise.all([
    getMyWork(user, query),
    listProjects(user, "ALL"),
  ]);
  const canCreate = user.role !== "TEAM_MEMBER";
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>My work</h1>
          <p className="lede">What you need to do. An update on the task is the daily update.</p>
        </div>
      </div>
      <details className="filters">
        <summary>Filters</summary>
        <form className="filter-body" action="/" method="get">
          <label className="field">
            <span>Project</span>
            <select name="projectId" defaultValue={query.projectId ?? ""}>
              <option value="">All projects</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select name="status" defaultValue={query.status ?? ""}>
              <option value="">Any open status</option>
              {["TODO", "DOING", "NEEDS_REVIEW", "DONE"].map((status) => (
                <option key={status} value={status}>{labelStatus(status)}</option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" name="overdue" value="1" defaultChecked={query.overdue === "1"} />
            <span>Overdue</span>
          </label>
          <label className="check">
            <input type="checkbox" name="blocked" value="1" defaultChecked={query.blocked === "1"} />
            <span>Blocked</span>
          </label>
          <button className="btn btn-secondary" type="submit">Apply</button>
          <a className="btn btn-quiet" href="/">Clear</a>
        </form>
      </details>
      <Group testId="section-overdue" title="Overdue" tone="sec-overdue" tasks={work.overdue} empty={null} />
      <Group
        testId="section-today"
        title="Today"
        tone="sec-today"
        tasks={work.dueToday}
        empty={
          <Empty
            title="You have no tasks due today"
            body={work.overdue.length ? "Overdue work is listed above." : "You’re clear for now."}
            action={canCreate ? <a className="btn btn-primary" href="/projects">Open a project</a> : undefined}
          />
        }
      />
      <Group testId="section-upcoming" title="Upcoming" tone="sec-upcoming" tasks={work.upcoming} empty={null} />
      {query.status === "DONE" ? (
        <Group testId="section-done" title="Done" tone="sec-updates" tasks={work.done} empty={<p className="muted">No done tasks match.</p>} />
      ) : null}
    </div>
  );
}

function Group({
  testId,
  title,
  tone,
  tasks,
  empty,
}: {
  testId: string;
  title: string;
  tone: string;
  tasks: Awaited<ReturnType<typeof getMyWork>>["dueToday"];
  empty: React.ReactNode;
}) {
  if (tasks.length === 0 && !empty) return null;
  return (
    <section className={`section ${tone}`} data-testid={testId}>
      <h2>{title}</h2>
      {tasks.length === 0 ? empty : (
        <div className="stack">
          {tasks.map((task) => (
            <a key={task.id} className="card task-card" href={`/tasks/${task.id}`} data-testid="task-card">
              <div className="card-top">
                <h3 className="title">{task.title}</h3>
                <StatusPill status={task.status} />
              </div>
              <p className="proj">{task.project.name}</p>
              <div className="card-foot">
                <Due due={task.dueDate} status={task.status} />
                {task.blocked ? <span className="pill pill-blocked">Blocked</span> : null}
                {task.priority === "HIGH" ? <span className="pill pill-prio">High priority</span> : null}
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
