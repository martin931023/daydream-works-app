import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { InviteForm } from "@/components/account-forms";
import { labelRole } from "@/components/display";
import { prisma } from "@/lib/db";

export const metadata = { title: "People" };

export default async function PeoplePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") {
    return (
      <div className="empty">
        <h1>Only a director can manage people</h1>
        <a className="btn btn-primary" href="/settings">Back to account</a>
      </div>
    );
  }
  const people = await prisma.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, role: true, active: true },
  });
  return (
    <div className="stack">
      <div>
        <h1>People</h1>
        <p className="lede">Invite someone with a link. No email is sent from this app.</p>
      </div>
      <InviteForm />
      <section className="panel">
        <h2>Everyone</h2>
        <ul className="people">
          {people.map((person) => (
            <li key={person.id} className="person">
              <span>
                <strong>{person.name}</strong>
                <span className="meta"> {person.email}</span>
              </span>
              <span className="pill">{labelRole(person.role)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
