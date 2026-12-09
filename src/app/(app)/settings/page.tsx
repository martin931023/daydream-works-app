import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LogoutButton, ProfileForm } from "@/components/account-forms";
import { labelRole } from "@/components/display";

export const metadata = { title: "Account" };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <div className="stack">
      <div>
        <h1>Account</h1>
        <p className="lede">{user.email} · {labelRole(user.role)}</p>
        <p className="muted">Times are shown in Malaysia (Asia/Kuala_Lumpur).</p>
      </div>
      <ProfileForm name={user.name} />
      {user.role === "ADMIN" ? <a className="btn btn-secondary" href="/people">People and invites</a> : null}
      <LogoutButton className="btn btn-secondary" />
    </div>
  );
}
