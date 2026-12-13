import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ClockCard } from "@/components/clock-card";
import { SimpleButton, UpdateForm } from "@/components/task-forms";
import { Due, NameCode, StatusPill, firstParam, labelStatus } from "@/components/display";
import { colourHex, projectInitials } from "@/lib/colour";
import { addDays, formatDisplayDate, greetingFor, startOfWeekMonday, weekdayShort } from "@/lib/dates";
import { memberProjects, myOpenClock, suggestProject } from "@/lib/services/clock";
import { listProjects } from "@/lib/services/projects";
import { getMyWork } from "@/lib/services/tasks";
import { taskQuerySchema } from "@/lib/validators";

export const metadata = { title: "My Work" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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
  const [work, projects, open, suggestion, member] = await Promise.all([
    getMyWork(user, query),
    listProjects(user, "ALL"),
    myOpenClock(user),
    suggestProject(user),
    memberProjects(user),
  ]);
  const today = work.today;
  const weekStart = startOfWeekMonday(today);
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const openTasks = [...work.overdue, ...work.dueToday, ...work.upcoming];
  const first = user.name.trim().split(/\s+/)[0];
  const byId = new Map(projects.map((project) => [project.id, project]));
  const choices = member.map((project) => ({ ...project, code: byId.get(project.id)?.code }));
  const filtered = Boolean(query.projectId || query.status || query.overdue || query.blocked);
  const focus = work.overdue[0];
  const otherLate = work.overdue.slice(1);
  const counts = [
    work.overdue.length && work.overdue.length + " overdue",
    work.dueToday.length && work.dueToday.length + " due today",
  ].filter(Boolean).join(" and ");

  return (
    <div className="work-page">
      <header className="work-intro">
        <div>
          <h1>My work</h1>
          <time dateTime={today}>{weekdayShort(today)}, {formatDisplayDate(today)}</time>
        </div>
        <h2>{greetingFor()}, {first}. {counts ? counts + "." : filtered ? "No matching tasks due today." : "You’re clear for today."}</h2>
      </header>
      <div className="work-list">
        {focus && (
          <section data-testid="section-overdue" aria-label="Overdue" className="work-late">
            <WorkItem task={focus} today={today} archived={byId.get(focus.project.id)?.state === "ARCHIVED"} />
            {otherLate.length > 0 && (
              <details className="work-more">
                <summary>{otherLate.length} more overdue</summary>
                <Group testId="other-overdue" title="Overdue" tone="over" tasks={otherLate} empty={null} />
              </details>
            )}
          </section>
        )}
        <section data-testid="section-today" className="work-today">
          <div className="work-tools">
            <h2>Due today</h2>
            <details className="work-filters">
              <summary>{filtered ? "Filters on" : "Filters"}
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"><path d="M3 4h8m4 0h6M3 12h3m4 0h11M3 20h12m4 0h2M15 1v6M7 9v6M17 17v6" /></svg>
              </summary>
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
          </div>
          {filtered && <a href="/" className="clear-work">Clear filters</a>}
          {work.dueToday.length === 0 && <p className="work-clear">You have no tasks due today{filtered ? " matching these filters" : ""}.</p>}
          {work.dueToday.map((task) => <WorkItem key={task.id} task={task} today={today} archived={byId.get(task.project.id)?.state === "ARCHIVED"} />)}
        </section>
        {work.upcoming.length > 0 && (
          <details className="work-more" open={(!focus && !work.dueToday.length) || filtered}>
            <summary>Upcoming tasks · {work.upcoming.length}</summary>
            <Group testId="section-upcoming" title="Upcoming" tone="up" tasks={work.upcoming} empty={null} />
          </details>
        )}
      </div>
      <ClockCard open={open} suggestion={suggestion} projects={choices} />
      <div className="work-week">
        <div className="strip-head">
          <h2>This week</h2>
          <span>{formatDisplayDate(weekStart)} – {formatDisplayDate(addDays(weekStart, 6))}</span>
        </div>
        <div className="strip">
          {weekDays.map((date) => {
            const tasks = openTasks.filter((task) => task.dueDate === date);
            const late = tasks.filter((task) => task.dueDate < today).length;
            const tone = date === today ? "now" : date < today ? "past" : "";
            const colours = [...new Set(tasks.map((task) => colourHex(task.project.colour)))];
            return (
              <div key={date} className={`day ${tone}`}>
                <div className="dn">{weekdayShort(date)}</div>
                <div className="dd">{Number(date.slice(8))}</div>
                <div className="dots">{colours.slice(0, 4).map((colour) => <i key={colour} className="dot" style={{ background: date === today ? "#FFF6EB" : colour }} />)}</div>
                <div className={`ct${late ? " late" : ""}`}>{tasks.length === 0 ? "Free" : late ? `${late} late` : `${tasks.length} due`}</div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="work-finished">
        <Group testId="section-done" title="Done" tone="done" tasks={work.done.slice(0, 6)} empty={null} />
      </div>
    </div>
  );
}

type WorkTask = Awaited<ReturnType<typeof getMyWork>>["dueToday"][number];

function WorkItem({ task, today, archived }: { task: WorkTask; today: string; archived: boolean }) {
  const days = Math.round((Date.parse(today) - Date.parse(task.dueDate)) / 86400000);
  const late = days > 0;
  const due = formatDisplayDate(task.dueDate);
  const editable = !archived && !task.blocked;
  const start = editable && task.status === "TODO";
  const update = editable && task.status === "DOING";
  const path = "/tasks/" + task.id;
  return (
    <article className={late ? "work-item focus-task" : "work-item"}>
      {late && (
        <div className="late-line">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M20 8A9 9 0 1 0 12 21M11 7v5l3 2M20 13v4M20 21v.01" />
          </svg>
          <span>Overdue by {days} {days === 1 ? "day" : "days"}</span>
          <time dateTime={task.dueDate}>{task.dueDate.slice(0, 4) === today.slice(0, 4) ? due.slice(0,-5) : due}</time>
        </div>
      )}
      <div className="work-badges">
        {(!late || !start) && <span className={`pill pill-${task.status.toLowerCase()}`}>{task.status === "DOING" ? "In progress" : labelStatus(task.status)}</span>}
        {task.blocked && <span className="pill pill-blocked">Blocked</span>}
        {archived && <span className="pill">Archived</span>}
      </div>
      <a href={path} data-testid="task-card" className="work-title">
        <h3>{task.title}</h3>
        <span>{task.project.name}{task.priority === "HIGH" && " · High priority"}</span>
      </a>
      {start && <SimpleButton url={`/api/tasks/${task.id}/start`} label="Start work" testId="start-work" />}
      {update && <UpdateForm taskId={task.id} reviewRequired={task.reviewRequired} compact />}
      {late && !start && !update && <a className="btn btn-primary" href={path}>View task</a>}
    </article>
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
  tone: "over" | "today" | "up" | "done";
  tasks: Awaited<ReturnType<typeof getMyWork>>["dueToday"];
  empty: React.ReactNode;
}) {
  if (tasks.length === 0 && !empty) return null;
  return (
    <section className={`section sec-${tone === "over" ? "overdue" : tone === "up" ? "upcoming" : tone}`} data-testid={testId}>
      <h2>{title} <span className="cnt">{tasks.length}</span></h2>
      {tasks.length === 0 ? empty : (
        <div className="stack">
          {tasks.map((task) => (
            <a key={task.id} className={`tcard ${tone}`} href={`/tasks/${task.id}`} data-testid="task-card">
              <DateBlock due={task.dueDate} tone={tone} />
              <div>
                <h3 className="title">{task.title}</h3>
                <p className="proj">
                  <span className="pchip" style={{ background: colourHex(task.project.colour) }}>{projectInitials(task.project.name)}</span>
                  <NameCode name={task.project.name} code={task.project.code} />
                </p>
                <div className="meta">
                  <Due due={task.dueDate} status={task.status} />
                  <StatusPill status={task.status} />
                  {task.blocked ? <span className="pill pill-blocked">Blocked</span> : null}
                  {task.priority === "HIGH" ? <span className="pill pill-prio">High priority</span> : null}
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function DateBlock({ due, tone }: { due: string; tone: "over" | "today" | "up" | "done" }) {
  const day = String(Number(due.slice(8)));
  const month = MONTHS[Number(due.slice(5, 7)) - 1] ?? "";
  if (tone === "done") {
    return <div className="dblock done"><span className="m">Done</span><span className="d">✓</span></div>;
  }
  if (tone === "today") {
    return <div className="dblock today"><span className="m">Today</span><span className="d">{day}</span></div>;
  }
  return <div className={`dblock ${tone}`}><span className="m">{month}</span><span className="d">{day}</span></div>;
}
