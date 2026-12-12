import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { CodeRow, NewCodeForm } from "@/components/code-forms";
import { isManagerRole } from "@/lib/permissions";
import { listProjectCodes } from "@/lib/services/codes";

export const metadata = { title: "Project codes" };

export default async function ProjectCodesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const manager = isManagerRole(user);
  const codes = await listProjectCodes(user, manager ? "manage" : "read");
  const needsCode = codes.filter((item) => !item.code);
  const coded = codes.filter((item) => item.code);
  const real = coded.filter((item) => !item.demo);
  const demo = coded.filter((item) => item.demo);
  return (
    <div data-testid="project-codes">
      <h1>Project codes</h1>
      <p className="lede">
        {manager
          ? "Active codes show up in the claim form. Deactivate a code when the job is finished."
          : "Job codes you can claim against. A project manager or the director edits this list."}
      </p>
      {manager ? <NewCodeForm /> : null}
      {needsCode.length ? (
        <section className="section">
          <h2>No code yet</h2>
          <p className="lede">These projects have no code. They stay out of the claim form until one is added.</p>
          <div className="stack">
            {needsCode.map((item) => (
              <CodeRow key={item.id} id={item.id} code={item.code} name={item.name} active={item.active} readOnly={!manager} />
            ))}
          </div>
        </section>
      ) : null}
      <section className="section">
        <h2>Active codes</h2>
        <div className="stack">
          {real.filter((item) => item.active).map((item) => (
            <CodeRow key={item.id} id={item.id} code={item.code} name={item.name} active={item.active} readOnly={!manager} />
          ))}
          {real.every((item) => !item.active) ? <p className="muted">No active codes yet.</p> : null}
        </div>
      </section>
      <section className="section">
        <h2>Inactive</h2>
        <div className="stack">
          {real.filter((item) => !item.active).length === 0 ? <p className="muted">No inactive codes.</p> : null}
          {real.filter((item) => !item.active).map((item) => (
            <CodeRow key={item.id} id={item.id} code={item.code} name={item.name} active={item.active} readOnly={!manager} />
          ))}
        </div>
      </section>
      <section className="section">
        <h2>Demo codes</h2>
        <p className="muted">Fictional sample projects. They stay separate from the live code list.</p>
        <div className="stack">
          {demo.length === 0 ? <p className="muted">No demo codes.</p> : null}
          {demo.map((item) => (
            <CodeRow key={item.id} id={item.id} code={item.code} name={item.name} active={item.active} readOnly={!manager} />
          ))}
        </div>
      </section>
    </div>
  );
}
