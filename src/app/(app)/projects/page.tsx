import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Empty, NameCode, firstParam, labelState, labelType } from "@/components/display";
import { colourHex, projectInitials } from "@/lib/colour";
import { formatDisplayDate } from "@/lib/dates";
import { listProjects } from "@/lib/services/projects";

export const metadata = { title: "Projects" };

const STATES = ["ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED", "ALL"] as const;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const state = firstParam(sp.state) || "ACTIVE";
  const projects = await listProjects(user, STATES.includes(state as (typeof STATES)[number]) ? state : "ACTIVE");
  const canCreate = user.role !== "TEAM_MEMBER";
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Projects</h1>
          <p className="lede">Active work, who manages it, and what is overdue.</p>
        </div>
        {canCreate ? <a className="btn btn-primary" href="/projects/new">New project</a> : null}
      </div>
      <div className="tabs">
        {STATES.map((item) => (
          <a key={item} className="tab" href={item === "ACTIVE" ? "/projects" : `/projects?state=${item}`} aria-current={state === item ? "page" : undefined}>
            {item === "ALL" ? "All" : labelState(item)}
          </a>
        ))}
      </div>
      {projects.length === 0 ? (
        <Empty
          title={state === "ACTIVE" ? "No active projects" : "Nothing in this list"}
          body={canCreate ? "Create a project, then assign the first task." : "When you’re added to a project, it will show up here."}
          action={canCreate ? <a className="btn btn-primary" href="/projects/new">Create a project</a> : undefined}
        />
      ) : (
        <div className="pgrid">
          {projects.map((project) => {
            const total = project.taskCount || 0;
            const done = project.doneCount || 0;
            const pct = total ? Math.round((done / total) * 100) : 0;
            return (
              <a key={project.id} className="pcard" href={`/projects/${project.id}`}>
                <div className={project.coverKey ? "cover" : "cover cover-empty"} style={{ background: colourHex(project.colour) }}>
                  {project.coverKey ? <img src={`/api/projects/${project.id}/cover`} alt="" /> : null}
                </div>
                <div className="pbody">
                  <div className="ptop">
                    <h2><NameCode name={project.name} code={project.code} /></h2>
                    <span className="pill">{labelState(project.state)}</span>
                  </div>
                  <p className="ptype">
                    <span className="pchip" style={{ background: colourHex(project.colour) }}>{projectInitials(project.name)}</span>
                    {labelType(project.type)}
                  </p>
                  <p className="facts">Project manager: <b>{project.projectManager.name}</b></p>
                  <p className="facts">
                    {project.nextMilestone
                      ? <>Next milestone: <b>{project.nextMilestone.title}</b> · {formatDisplayDate(project.nextMilestone.date)}</>
                      : "No upcoming milestone"}
                  </p>
                  <div className="prog">
                    <div className="row"><span>{pct}% complete</span><span>{done} of {total} tasks</span></div>
                    <div className="track"><i style={{ width: `${pct}%` }} /></div>
                  </div>
                  <div className="pfoot">
                    <span className={project.overdueCount ? "pill pill-blocked" : "pill"}>{project.overdueCount ? `${project.overdueCount} overdue` : "None overdue"}</span>
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
