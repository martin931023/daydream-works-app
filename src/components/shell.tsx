import type { SessionUser } from "@/lib/auth";
import { LogoutButton } from "./account-forms";
import { DoneToast } from "./done-toast";
import { Flower } from "./flower";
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
          <Flower />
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
          <a className="mobile-mark" href="/"><Flower small onCream />Daydream</a>
          <form className="search" action="/search" role="search">
            <input name="q" type="search" placeholder="Search tasks, projects, files" aria-label="Search" />
          </form>
          <div className="top-links">
            <a className="icon-link" href="/search">Search</a>
            <a className="icon-link notify-link" href="/notifications" aria-label="Notifications">
              <svg className="bell" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
                <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 3 8H3c1-1.5 3-3 3-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              <span className="notify-word">Notifications</span>
              {unread > 0 ? <span className="badge">{unread}</span> : null}
            </a>
            <a className="icon-link" href="/settings">Account</a>
          </div>
        </header>
        <div className="content">{children}</div>
        <DoneToast />
      </div>
      <MainNav showOverview={showOverview} variant="bottom" />
    </div>
  );
}
