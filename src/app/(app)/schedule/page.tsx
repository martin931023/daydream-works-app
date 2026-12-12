import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LeavePanel } from "@/components/leave-form";
import { StatusPill, labelRole } from "@/components/display";
import { colourHex } from "@/lib/colour";
import { formatDisplayDate } from "@/lib/dates";
import { ROLES } from "@/lib/labels";
import { listProjects } from "@/lib/services/projects";
import { getSchedule } from "@/lib/services/schedule";
import { scheduleQuerySchema } from "@/lib/validators";
import { firstParam } from "@/components/display";

export const metadata = { title: "Schedule" };

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const parsed = scheduleQuerySchema.safeParse({
    view: firstParam(sp.view),
    anchor: firstParam(sp.anchor),
    day: firstParam(sp.day),
    projectId: firstParam(sp.projectId),
    role: firstParam(sp.role),
    mine: firstParam(sp.mine),
  });
  const query = parsed.success ? parsed.data : {};
  const [schedule, projects] = await Promise.all([
    getSchedule(user, query),
    listProjects(user, "ALL"),
  ]);
  const filters = { projectId: query.projectId, role: query.role, mine: query.mine };
  const people = schedule.people.map((person) => ({ id: person.id, name: person.name }));

  return (
    <div className="schedule-page">
      <div className="page-head">
        <div>
          <h1>Team schedule</h1>
          <p className="lede">Who is working, and who is on leave.</p>
        </div>
      </div>
      <div className="actions" style={{ margin: "12px 0" }}>
        {(["week", "fortnight", "month"] as const).map((view) => (
          <a
            key={view}
            className="tab"
            href={scheduleQuery(view, schedule.anchor, query)}
            aria-current={schedule.view === view ? "page" : undefined}
          >
            {view === "week" ? "This week" : view === "fortnight" ? "2 weeks" : "Month"}
          </a>
        ))}
      </div>
      <div className="actions" style={{ marginBottom: 12 }}>
        <a className="btn btn-secondary" href={scheduleQuery(schedule.view, schedule.prevAnchor, query)}>Previous</a>
        <a className="btn btn-secondary" href={scheduleQuery(schedule.view, schedule.today, { ...query, day: schedule.today })}>Today</a>
        <a className="btn btn-secondary" href={scheduleQuery(schedule.view, schedule.nextAnchor, query)}>Next</a>
      </div>
      <form className="filter-body" action="/schedule" method="get">
        <input type="hidden" name="view" value={schedule.view} />
        <input type="hidden" name="anchor" value={schedule.anchor} />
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
          <span>Role</span>
          <select name="role" defaultValue={query.role ?? ""}>
            <option value="">Everyone</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>{labelRole(role)}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" name="mine" value="1" defaultChecked={query.mine === "1"} />
          <span>Only me</span>
        </label>
        <button className="btn btn-secondary" type="submit">Apply</button>
        <a className="btn btn-quiet" href={`/schedule?view=${schedule.view}`}>Clear</a>
      </form>

      <div className={`schedule-board${schedule.view === "week" ? " is-week" : ""}`} data-testid="schedule-grid">
        <table>
          <thead>
            <tr>
              <th>Person</th>
              {schedule.days.map((day) => (
                <th key={day.date} className={day.isToday ? "is-today" : undefined}>{day.shortLabel}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {schedule.people.map((person) => (
              <tr key={person.id}>
                <th>
                  <span className="title">{person.name}</span>
                  <div className="meta">{person.roleLabel}</div>
                </th>
                {schedule.days.map((day) => (
                  <td key={day.date}>
                    <DayCell cell={person.days[day.date]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {schedule.people.length === 0 ? <p className="muted">No one matches these filters.</p> : null}
      </div>

      <div className="day-board" data-testid="schedule-day">
        <div className="actions" style={{ marginBottom: 12 }}>
          {schedule.days.map((day) => (
            <a
              key={day.date}
              className="tab"
              href={scheduleQuery(schedule.view, schedule.anchor, { ...filters, day: day.date })}
              aria-current={day.date === schedule.selectedDay ? "page" : undefined}
            >
              {day.label}
            </a>
          ))}
        </div>
        <h2>{formatDisplayDate(schedule.selectedDay)}</h2>
        <div className="stack">
          {schedule.people.map((person) => (
            <article key={person.id} className="card">
              <h3 className="title">{person.name}</h3>
              <p className="meta">{person.roleLabel}</p>
              <DayCell cell={person.days[schedule.selectedDay]} />
            </article>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 28 }}>
        <LeavePanel
          people={people}
          currentUserId={user.id}
          isDirector={user.role === "ADMIN"}
          leaves={schedule.editableLeaves}
        />
      </div>
    </div>
  );
}

function scheduleQuery(
  view: string,
  anchor: string,
  query: { projectId?: string; role?: string; mine?: string; day?: string },
) {
  const params = new URLSearchParams({ view, anchor });
  if (query.projectId) params.set("projectId", query.projectId);
  if (query.role) params.set("role", query.role);
  if (query.mine) params.set("mine", query.mine);
  if (query.day) params.set("day", query.day);
  return `/schedule?${params.toString()}`;
}

function DayCell({
  cell,
}: {
  cell?: {
    leaves: { halfDay: boolean; label: string; typeLabel?: string; note?: string | null }[];
    tasks: (
      | {
          visible: true;
          id: string;
          title: string;
          projectName: string;
          projectCode?: string | null;
          projectColour?: string;
          status: string;
          blocked: boolean;
          overdue: boolean;
        }
      | { visible: false; status: string; blocked: boolean; overdue: boolean }
    )[];
  };
}) {
  if (!cell) return null;
  return (
    <div className="day-cell">
      {cell.leaves.map((leave, index) => (
        <div key={index} className={leave.halfDay ? "leave-block half" : "leave-block"} data-testid="leave-block">
          <strong>{leave.label}</strong>
          {leave.halfDay ? <div>Half day</div> : null}
          {leave.typeLabel ? <div>{leave.typeLabel}</div> : null}
          {leave.note ? <div className="meta">{leave.note}</div> : null}
        </div>
      ))}
      {cell.tasks.map((task, index) =>
        task.visible ? (
          <a key={task.id} className="task-chip" href={`/tasks/${task.id}`} style={task.projectColour ? { background: colourHex(task.projectColour) } : undefined}>
            <span className="title">{task.title}</span>
            <span className="meta">{task.projectName}{task.projectCode ? <span className="code-mark">{task.projectCode}</span> : null}</span>
            <span className="pill-inline">
              <StatusPill status={task.status} />
              {task.blocked ? <span className="pill pill-blocked">Blocked</span> : null}
              {task.overdue ? <span className="due overdue">Overdue</span> : null}
            </span>
          </a>
        ) : (
          <div key={index} className="busy-block" data-testid="busy-block">
            <strong>Busy</strong>
            <span className="pill-inline">
              <StatusPill status={task.status} />
              {task.blocked ? <span className="pill pill-blocked">Blocked</span> : null}
              {task.overdue ? <span className="due overdue">Overdue</span> : null}
            </span>
          </div>
        ),
      )}
    </div>
  );
}
