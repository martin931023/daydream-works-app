import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ClockCard } from "@/components/clock-card";
import { KlHero } from "@/components/kl-hero";
import { Due, Empty, StatusPill, firstParam, labelStatus } from "@/components/display";
import { Flower } from "@/components/flower";
import { colourHex, projectInitials } from "@/lib/colour";
import { addDays, formatDisplayDate, formatLongDate, greetingFor, klToday, startOfWeekMonday, weekdayShort } from "@/lib/dates";
import { memberProjects, myOpenClock, suggestProject } from "@/lib/services/clock";
import { listProjects } from "@/lib/services/projects";
import { getMyWork } from "@/lib/services/tasks";
import { taskQuerySchema } from "@/lib/validators";

export const metadata = { title: "My Work" };

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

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
  const today = klToday();
  const weekStart = startOfWeekMonday(today);
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const openTasks = [...work.overdue, ...work.dueToday, ...work.upcoming];
  const thisWeek = openTasks.filter((task) => task.dueDate >= weekStart && task.dueDate <= addDays(weekStart, 6));
  const first = user.name.split(" ")[0] ?? user.name;

  return (
    <div>
      <div className="hero">
        <div>
          <KlHero date={formatLongDate(today)} greeting={`${greetingFor()}, ${first}`} />
          <p className="lede">
            {work.overdue.length
              ? `${work.overdue.length === 1 ? "One task is overdue" : `${work.overdue.length} tasks are overdue`}${work.dueToday.length ? " and one is due today." : "."}`
              : work.dueToday.length
                ? "You have work due today."
                : "You’re clear for now."}
          </p>
        </div>
        <div className="tiles">
          <div className="tile t-over"><div className="l">Overdue</div><div className="n">{work.overdue.length}</div><div className="s">{work.overdue.length ? "Needs you first" : "All clear"}</div></div>
          <div className="tile t-today"><div className="l">Today</div><div className="n">{work.dueToday.length}</div><div className="s">{work.dueToday.length ? "Due by tonight" : "Nothing due"}</div></div>
          <div className="tile t-week"><div className="l">This week</div><div className="n">{thisWeek.length}</div><div className="s">{weekdayShort(weekStart)} {weekStart.slice(8)} – {weekdayShort(addDays(weekStart, 6))} {addDays(weekStart, 6).slice(8)}</div></div>
        </div>
      </div>
      <ClockCard open={open} suggestion={suggestion} projects={member} />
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
      <Group testId="section-overdue" title="Overdue" tone="over" tasks={work.overdue} empty={<FlowerEmpty title="Nothing overdue, nice" body="Overdue work will show here." />} />
      <Group
        testId="section-today"
        title="Today"
        tone="today"
        tasks={work.dueToday}
        empty={<Empty title="You have no tasks due today" body={work.overdue.length ? "Overdue work is listed above." : "You’re clear for now."} />}
      />
      <Group testId="section-upcoming" title="Upcoming" tone="up" tasks={work.upcoming} empty={null} />
      <Group testId="section-done" title="Done" tone="done" tasks={work.done.slice(0, 6)} empty={null} />
    </div>
  );
}

function FlowerEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty flower-empty">
      <div className="fl"><Flower /></div>
      <div>
        <h3>{title}</h3>
        <p>{body}</p>
      </div>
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
                  {task.project.name}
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
