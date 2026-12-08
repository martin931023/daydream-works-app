import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { NewProjectForm } from "@/components/project-forms";
import { listDirectory } from "@/lib/services/accounts";

export const metadata = { title: "New project" };

export default async function NewProjectPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "TEAM_MEMBER") {
    return (
      <div className="empty">
        <h1>Only project managers and directors can create projects</h1>
        <a className="btn btn-primary" href="/projects">Back to projects</a>
      </div>
    );
  }
  const people = await listDirectory(user);
  const managers = people.filter((person) => person.role === "ADMIN" || person.role === "PROJECT_MANAGER");
  const visibleManagers = user.role === "PROJECT_MANAGER" ? managers.filter((person) => person.id === user.id) : managers;
  const staff = people.filter((person) => person.id !== user.id);
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>New project</h1>
          <p className="lede">Name it and choose one project manager. You can add the team now or later.</p>
        </div>
      </div>
      <NewProjectForm
        managers={visibleManagers}
        staff={staff}
        currentUserId={user.id}
        lockManager={user.role === "PROJECT_MANAGER"}
      />
    </div>
  );
}
