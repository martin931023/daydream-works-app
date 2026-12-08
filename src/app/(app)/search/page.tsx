import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { StatusPill, firstParam, labelRevision, labelState } from "@/components/display";
import { searchAll } from "@/lib/services/search";

export const metadata = { title: "Search" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const q = (firstParam((await searchParams).q) || "").trim();
  const results = q.length >= 2 ? await searchAll(user, q) : null;
  return (
    <div>
      <h1>Search</h1>
      <form className="search" action="/search" style={{ display: "flex", margin: "12px 0 20px" }}>
        <input name="q" defaultValue={q} aria-label="Search" placeholder="Tasks, projects, file names" />
        <button className="btn btn-primary" type="submit">Search</button>
      </form>
      {q.length > 0 && q.length < 2 ? <p>Type at least 2 characters.</p> : null}
      {!results ? <p className="muted">Search your projects, tasks, and file names.</p> : null}
      {results ? (
        <div className="stack">
          <section>
            <h2>Projects</h2>
            {results.projects.length === 0 ? <p className="muted">No projects.</p> : results.projects.map((project) => (
              <a key={project.id} className="row" href={`/projects/${project.id}`}>
                <strong>{project.name}</strong>
                <span className="meta">{project.code || labelState(project.state)}{project.clientName ? ` · ${project.clientName}` : ""}</span>
              </a>
            ))}
          </section>
          <section>
            <h2>Tasks</h2>
            {results.tasks.length === 0 ? <p className="muted">No tasks.</p> : results.tasks.map((task) => (
              <a key={task.id} className="row" href={`/tasks/${task.id}`}>
                <div>
                  <strong>{task.title}</strong>
                  <p className="meta">{task.project.name}</p>
                </div>
                <StatusPill status={task.status} />
              </a>
            ))}
          </section>
          <section>
            <h2>Files</h2>
            {results.files.length === 0 ? <p className="muted">No files.</p> : results.files.map((file) => (
              <a key={file.id} className="row" href={`/projects/${file.document.projectId}?tab=files`}>
                <div>
                  <strong>{file.document.title}</strong>
                  <p className="meta">{file.originalName} · Rev {file.revisionNumber} · {file.document.project.name}</p>
                </div>
                <span className="pill">{labelRevision(file.state)}</span>
              </a>
            ))}
          </section>
        </div>
      ) : null}
    </div>
  );
}
