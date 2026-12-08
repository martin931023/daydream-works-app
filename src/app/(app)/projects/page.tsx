import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Empty, firstParam, labelState, labelType } from "@/components/display";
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
        <div className="grid-cards">
          {projects.map((project) => (
            <a key={project.id} className="card project-card" href={`/projects/${project.id}`}>
              <div className="card-top">
                <h2>{project.name}</h2>
                <span className="pill">{labelState(project.state)}</span>
              </div>
              <p className="meta">{labelType(project.type)}</p>
              <p>Project manager: {project.projectManager.name}</p>
              <p>
                {project.nextMilestone
                  ? `Next milestone: ${project.nextMilestone.title} · ${formatDisplayDate(project.nextMilestone.date)}`
                  : "No upcoming milestone"}
              </p>
              <p className={project.overdueCount ? "due overdue" : "muted"}>
                {project.overdueCount ? `${project.overdueCount} overdue` : "None overdue"}
              </p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
