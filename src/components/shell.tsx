import { TaskRenderProvider } from "./task-refresh";
import type { SessionUser } from "@/lib/auth";
import { LogoutButton } from "./account-forms";
import { DoneToast } from "./done-toast";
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
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
  const showOverview = user.role === "ADMIN" || user.role === "PROJECT_MANAGER";
  return (
    <div className="app">
      <aside className="sidebar">
        <a className="wordmark" href="/">
          <span className="mark-name">
            Daydream
            <span>Works</span>
          </span>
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
            <a className="icon-link" href="/search" aria-label="Search">
              <svg className="mobile-action" aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="10.6" cy="10.6" r="7.6" /><path d="m16.3 16.3 5 5" />
              </svg>
              <span className="top-label">Search</span>
            </a>
            <a className="icon-link notify-link" href="/notifications" aria-label="Notifications">
              <svg className="bell" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
                <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 3 8H3c1-1.5 3-3 3-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              <span className="notify-word">Notifications</span>
              {unread > 0 ? <span className="badge">{unread}</span> : null}
            </a>
            <a className="icon-link" href="/settings" aria-label="Account">
              <span className="mobile-action account-avatar" aria-hidden="true">{initials}</span>
              <span className="top-label">Account</span>
            </a>
          </div>
        </header>
        <div className="content">
          <TaskRenderProvider renderedAt={Date.now()}>{children}</TaskRenderProvider>
        </div>
        <DoneToast />
      </div>
      <MainNav showOverview={showOverview} variant="bottom" />
    </div>
  );
}
