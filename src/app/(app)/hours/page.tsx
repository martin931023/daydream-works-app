import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { formatDisplayDate, klToday, weekdayShort } from "@/lib/dates";
import { hourFilterPeople, hoursSheet, whosOnSite } from "@/lib/services/clock";
import { listProjects } from "@/lib/services/projects";
import { NameCode, firstParam } from "@/components/display";

export const metadata = { title: "Site & hours" };

export default async function HoursPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const manager = user.role === "ADMIN" || user.role === "PROJECT_MANAGER";
  const asked = firstParam(sp.view);
  const view = asked === "sheet" || asked === "onsite" ? asked : manager ? "onsite" : "sheet";
  if (view === "onsite" && !manager) redirect("/hours?view=sheet");
  const anchor = firstParam(sp.anchor) || klToday();
  const span = firstParam(sp.span) === "month" ? "month" : "week";
  const personId = firstParam(sp.personId);
  const projectId = firstParam(sp.projectId);
  const [projects, people] = await Promise.all([listProjects(user, "ALL"), hourFilterPeople(user)]);
  return (
    <div className="wide">
      <p className="eyebrow">Site & hours</p>
      <div className="head-row sheet-head">
        <div>
          <h1>{view === "onsite" ? "Who’s on site" : user.role === "TEAM_MEMBER" ? "My hours" : "Hours sheet"}</h1>
          <p className="lede">
            {view === "onsite"
              ? "Who is clocked in at each site right now, and anything that needs a check."
              : "Site hours per person and per project, for pay or claims."}
          </p>
        </div>
        {view === "sheet" ? (
          <a className="btn btn-primary" href={`/api/clock/export?view=${span}&anchor=${anchor}${personId ? `&personId=${personId}` : ""}${projectId ? `&projectId=${projectId}` : ""}`}>Export CSV</a>
        ) : null}
      </div>
      <div className="tabs">
        {manager ? <a className="tab" href="/hours?view=onsite" aria-current={view === "onsite" ? "page" : undefined}>Who’s on site</a> : null}
        <a className="tab" href={`/hours?view=sheet&span=${span}&anchor=${anchor}`} aria-current={view === "sheet" ? "page" : undefined}>Hours sheet</a>
      </div>
      {view === "onsite" ? <OnSite /> : <Sheet span={span} anchor={anchor} personId={personId} projectId={projectId} projects={user.role === "PROJECT_MANAGER" ? projects.filter((project) => project.projectManager.id === user.id) : projects} people={people} mineOnly={user.role === "TEAM_MEMBER"} />}
    </div>
  );
}

async function OnSite() {
  const user = await getCurrentUser();
  if (!user) return null;
  const data = await whosOnSite(user);
  const shown = [
    ...data.projects.filter((project) => project.onSite.length > 0),
    ...data.projects.filter((project) => project.onSite.length === 0 && project.expected.length > 0),
  ];
  const quiet = data.projects.length - shown.length;
  return (
    <div data-testid="whos-on-site">
      <div className="sum">
        <div className="stile t-over"><div className="l">On site now</div><div className="n">{data.onSite}</div><div className="s">Across {shown.length} project{shown.length === 1 ? "" : "s"}</div></div>
        <div className="stile t-week"><div className="l">Expected, not clocked in</div><div className="n">{data.expected}</div><div className="s">A task is due today</div></div>
        <div className="stile" style={{ background: "#FFD6C2" }}><div className="l">Flags</div><div className="n">{data.flags}</div><div className="s">Far, no location, or still open</div></div>
      </div>
      <div className="wgrid">
        {shown.map((project) => (
          <article key={project.id} className="wcard" data-testid="site-card">
            <div className="wtop" style={{ background: project.colour }}>
              <span className="pchip" style={{ background: "#FFF6EB" }}>{project.initials}</span>
              <div>
                <h3><NameCode name={project.name} code={project.code} /></h3>
                <div className="sub">{project.siteAddress ?? "No site address"} · PM {project.managerName}</div>
              </div>
            </div>
            <div className="wbody">
              <p className="grp-h">On site now</p>
              {project.onSite.length === 0 ? <p className="quiet">No one on site</p> : project.onSite.map((person) => (
                <div key={person.id} className="prow">
                  <div className="av">{initials(person.personName)}</div>
                  <div><b>{person.personName}</b><div className="r">Since {person.clockInLabel}</div></div>
                  <div className="rt">
                    {person.flags.map((flag) => <span key={flag} className="fpill">{flag}{person.distanceM ? ` · ${Math.round(person.distanceM)} m` : ""}</span>)}
                    {person.farReason ? <div className="r">Reason: {person.farReason}</div> : null}
                  </div>
                </div>
              ))}
              <p className="grp-h">Expected, not clocked in</p>
              {project.expected.length === 0 ? <p className="quiet">Everyone expected is clocked in, or nothing is due today.</p> : project.expected.map((person) => (
                <div key={person.id} className="prow miss">
                  <div className="av">{initials(person.name)}</div>
                  <div><b>{person.name}</b></div>
                  <span className="qpill">Expected today</span>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
      {quiet > 0 ? (
        <p className="quiet-sites">No one on site at {quiet} {shown.length ? "other " : ""}project{quiet === 1 ? "" : "s"}.</p>
      ) : null}
    </div>
  );
}

async function Sheet({
  span,
  anchor,
  personId,
  projectId,
  projects,
  people,
  mineOnly,
}: {
  span: "week" | "month";
  anchor: string;
  personId?: string;
  projectId?: string;
  projects: { id: string; name: string }[];
  people: { id: string; name: string }[];
  mineOnly: boolean;
}) {
  const user = await getCurrentUser();
  if (!user) return null;
  const data = await hoursSheet(user, { view: span, anchor, personId, projectId });
  const params = new URLSearchParams({ view: "sheet", span, anchor });
  if (personId) params.set("personId", personId);
  if (projectId) params.set("projectId", projectId);
  return (
    <div data-testid="hours-sheet">
      <div className="tabs">
        <a className="tab" href={`/hours?${new URLSearchParams({ ...Object.fromEntries(params), span: "week" })}`} aria-current={span === "week" ? "page" : undefined}>Week</a>
        <a className="tab" href={`/hours?${new URLSearchParams({ ...Object.fromEntries(params), span: "month" })}`} aria-current={span === "month" ? "page" : undefined}>Month</a>
      </div>
      <details className="filters">
        <summary>Filters</summary>
      <form className="filter-body" action="/hours" method="get">
        <input type="hidden" name="view" value="sheet" />
        <input type="hidden" name="span" value={span} />
        <input type="hidden" name="anchor" value={anchor} />
        {mineOnly ? null : (
          <label className="field">
            <span>Person</span>
            <select name="personId" defaultValue={personId ?? ""}>
              <option value="">Everyone</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          <span>Project</span>
          <select name="projectId" defaultValue={projectId ?? ""}>
            <option value="">All projects</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
        <button className="btn btn-secondary" type="submit">Apply</button>
      </form>
      </details>
      <p className="muted">{formatDisplayDate(data.from)} – {formatDisplayDate(data.to)}</p>
      <div className={`hours-frame ${span}`}>
      <p className="scroll-cue">Scroll sideways to see every day.</p>
      <div className="hours-scroll" data-testid="hours-scroll" tabIndex={0} aria-label="Hours by day. Scroll sideways for more days.">
        <div className={`hours-grid${span === "week" ? " is-week" : ""}`} style={span === "week" ? undefined : { gridTemplateColumns: `140px repeat(${data.dates.length}, minmax(64px, 1fr)) 72px` }}>
          <div className="hh l">Person</div>
          {data.dates.map((date) => (
            <div key={date} className={`hh${date === data.today ? " now" : ""}`}>
              {weekdayShort(date)}
              <b>{Number(date.slice(8))}</b>
            </div>
          ))}
          <div className="hh">Total</div>
          {data.people.map((person) => (
            <div key={person.id} className="hours-row">
              <div className="hp"><strong>{person.name}</strong></div>
              {person.days.map((day) => (
                <div key={day.date} className={`hc${day.entries.some((entry) => entry.flags.length) ? " flag" : ""}${day.date === data.today ? " now" : ""}`}>
                  <div className="h">{day.paidLabel}</div>
                  <div className="chips">
                    {projectChips(day.entries).map((chip) => (
                      <span key={chip.id} className="pchip" style={{ background: chip.colour }}>{chip.initials}{chip.count > 1 ? ` ${chip.count}` : ""}</span>
                    ))}
                  </div>
                  {day.entries.flatMap((entry) => entry.flags).slice(0, 1).map((flag) => <span key={flag} className="ftag">{flag}</span>)}
                </div>
              ))}
              <div className="hc tot"><div className="h">{person.totalLabel}</div></div>
            </div>
          ))}
        </div>
      </div>
      </div>
      <div className="hours-cards" data-testid="hours-cards">
        {data.people.map((person) => {
          const days = span === "month" ? person.days.filter((day) => day.entries.length > 0) : person.days;
          return (
          <article key={person.id} className="hcard">
            <h3>{person.name}</h3>
            {days.length === 0 ? <p>No hours in this month.</p> : null}
            {days.map((day) => (
              <p key={day.date}>
                {weekdayShort(day.date)} {Number(day.date.slice(8))} · {day.paidLabel}
                {projectChips(day.entries).map((chip) => (
                  <span key={chip.id} className="pchip" style={{ background: chip.colour, marginLeft: 6 }}>{chip.initials}{chip.count > 1 ? ` ${chip.count}` : ""}</span>
                ))}
              </p>
            ))}
            <p className="htot">Total · {person.totalLabel}</p>
          </article>
          );
        })}
      </div>
      {data.corrections.length ? (
        <div className="corr" data-testid="correction-note">
          <div>
            {data.corrections.map((item) => (
              <p key={item.id}><b>Edited by {item.editorName}:</b> {item.summary}. {item.reason}</p>
            ))}
          </div>
        </div>
      ) : null}
      <h2 className="strip-head">Total by project</h2>
      <div className="ptot">
        {data.projects.map((project) => (
          <div key={project.id} className="pt" style={{ background: project.colour }}>
            <div className="nm"><span className="pchip" style={{ background: "#FFF6EB" }}>{project.initials}</span><NameCode name={project.name} code={project.code} /></div>
            <div className="n">{project.paidLabel}</div>
            <div>{project.people.join(", ")}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function projectChips(entries: { projectId: string; projectColour: string; projectInitials: string }[]) {
  const grouped = new Map<string, { id: string; colour: string; initials: string; count: number }>();
  for (const entry of entries) {
    const current = grouped.get(entry.projectId) ?? { id: entry.projectId, colour: entry.projectColour, initials: entry.projectInitials, count: 0 };
    current.count += 1;
    grouped.set(entry.projectId, current);
  }
  return [...grouped.values()];
}

function initials(name: string) {
  const parts = name.split(" ").filter(Boolean);
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
}
