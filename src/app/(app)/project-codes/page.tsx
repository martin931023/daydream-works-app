import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { CodeRow, NewCodeForm } from "@/components/code-forms";
import { listProjectCodes } from "@/lib/services/codes";

export const metadata = { title: "Project codes" };

export default async function ProjectCodesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "TEAM_MEMBER") redirect("/claims");
  const codes = await listProjectCodes(user);
  const real = codes.filter((item) => !item.demo);
  const demo = codes.filter((item) => item.demo);
  return (
    <div data-testid="project-codes">
      <h1>Project codes</h1>
      <p className="lede">Active codes show up in the claim form. Deactivate a code when the job is finished.</p>
      <NewCodeForm />
      <section className="section">
        <h2>Active codes</h2>
        <div className="stack">
          {real.filter((item) => item.active).map((item) => (
            <CodeRow key={item.id} id={item.id} code={item.code} name={item.name} active={item.active} />
          ))}
          {real.every((item) => !item.active) ? <p className="muted">No active codes yet.</p> : null}
        </div>
      </section>
      <section className="section">
        <h2>Inactive</h2>
        <div className="stack">
          {real.filter((item) => !item.active).map((item) => (
            <CodeRow key={item.id} id={item.id} code={item.code} name={item.name} active={item.active} />
          ))}
        </div>
      </section>
      <section className="section">
        <h2>Demo codes</h2>
        <p className="muted">Fictional sample projects. They stay separate from the live code list.</p>
        <div className="stack">
          {demo.map((item) => (
            <CodeRow key={item.id} id={item.id} code={item.code} name={item.name} active={item.active} />
          ))}
        </div>
      </section>
    </div>
  );
}
