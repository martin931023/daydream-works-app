import type { SessionUser } from "@/lib/auth";
import { LogoutButton } from "./account-forms";
import { labelRole } from "./display";
import { MainNav } from "./nav";

export function Shell({
  user,
  unread,
  children,
}: {
  user: SessionUser;
  unread: number;
  children: React.ReactNode;
}) {
  const showOverview = user.role === "ADMIN" || user.role === "PROJECT_MANAGER";
  return (
    <div className="app">
      <aside className="sidebar">
        <a className="wordmark" href="/">
          Daydream
          <span>Works</span>
        </a>
        <MainNav showOverview={showOverview} variant="side" />
        <div className="side-user">
          <strong>{user.name}</strong>
          <div className="role">{labelRole(user.role)}</div>
          <div className="side-links">
            <a href="/settings">Account</a>
            <LogoutButton />
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <a className="mobile-mark" href="/">Daydream</a>
          <form className="search" action="/search" role="search">
            <input name="q" type="search" placeholder="Search tasks, projects, files" aria-label="Search" />
          </form>
          <div className="top-links">
            <a className="icon-link" href="/search">Search</a>
            <a className="icon-link" href="/notifications" aria-label={unread ? `${unread} unread notifications` : "Notifications"}>
              <span className="notify-word">Notifications</span>
              {unread > 0 ? <span className="badge">{unread}</span> : null}
            </a>
            <a className="icon-link" href="/settings">Account</a>
          </div>
        </header>
        <div className="content">{children}</div>
      </div>
      <MainNav showOverview={showOverview} variant="bottom" />
    </div>
  );
}
