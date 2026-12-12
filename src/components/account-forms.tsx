"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, send } from "./api";
import { formatDateTimeKL } from "@/lib/dates";
import { labelRole } from "./display";

export function LogoutButton({ className = "btn-quiet" }: { className?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await send("/api/auth/logout").catch(() => undefined);
        window.location.href = "/login";
      }}
    >
      Sign out
    </button>
  );
}

export function LoginForm({ nextPath }: { nextPath: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setPending(true);
        const form = new FormData(event.currentTarget);
        try {
          await send("/api/auth/login", {
            body: { email: form.get("email"), password: form.get("password") },
          });
          window.location.href = nextPath || "/";
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
          setPending(false);
        }
      }}
    >
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required suppressHydrationWarning />
      </label>
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="current-password" required suppressHydrationWarning />
      </label>
      <button className="btn btn-primary" type="submit" disabled={!ready || pending} suppressHydrationWarning>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function AcceptInviteForm({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        const form = new FormData(event.currentTarget);
        const password = String(form.get("password") || "");
        const confirm = String(form.get("confirm") || "");
        if (password !== confirm) {
          setError("Those passwords don’t match.");
          return;
        }
        setPending(true);
        try {
          await send("/api/invites/accept", { body: { token, password } });
          window.location.href = "/";
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
          setPending(false);
        }
      }}
    >
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <label className="field">
        <span>Confirm password</span>
        <input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <p className="muted">Use at least 10 characters.</p>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}

export function InviteForm() {
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setCopied(false);
        setPending(true);
        const form = new FormData(event.currentTarget);
        try {
          const data = await send("/api/invites", {
            body: { name: form.get("name"), email: form.get("email"), role: form.get("role") },
          });
          setLink(String(data.inviteUrl || ""));
          event.currentTarget.reset();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Invite someone</h2>
      <p className="lede">No email is sent. Copy the link and send it yourself. It expires in 14 days.</p>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Name</span>
        <input name="name" required />
      </label>
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" required />
      </label>
      <label className="field">
        <span>Role</span>
        <select name="role" defaultValue="TEAM_MEMBER">
          <option value="TEAM_MEMBER">{labelRole("TEAM_MEMBER")}</option>
          <option value="PROJECT_MANAGER">{labelRole("PROJECT_MANAGER")}</option>
          <option value="ADMIN">{labelRole("ADMIN")}</option>
        </select>
      </label>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating link…" : "Create invite link"}
      </button>
      {link ? (
        <label className="field" style={{ marginTop: 14 }}>
          <span>Invite link</span>
          <input data-testid="invite-link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </button>
        </label>
      ) : null}
    </form>
  );
}

export function ProfileForm({ name }: { name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setMessage(null);
        setPending(true);
        const form = new FormData(event.currentTarget);
        try {
          await send("/api/me", {
            method: "PATCH",
            body: {
              name: form.get("name"),
              currentPassword: form.get("currentPassword") || undefined,
              newPassword: form.get("newPassword") || undefined,
            },
          });
          setMessage("Saved.");
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Your account</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      {message ? <p className="banner success" role="status">{message}</p> : null}
      <label className="field">
        <span>Name</span>
        <input name="name" defaultValue={name} required />
      </label>
      <label className="field">
        <span>Current password</span>
        <input name="currentPassword" type="password" autoComplete="current-password" />
      </label>
      <label className="field">
        <span>New password</span>
        <input name="newPassword" type="password" autoComplete="new-password" />
      </label>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save account"}
      </button>
    </form>
  );
}

export function NotificationList({
  items,
}: {
  items: { id: string; title: string; body: string; read: boolean; taskId: string | null; projectId: string | null; createdAt: string }[];
}) {
  const [pending, setPending] = useState<string | null>(null);
  if (items.length === 0) return <div className="empty"><h2>No notifications</h2><p className="lede">Assignments, reviews, and blockers show up here.</p></div>;
  return (
    <div className="stack">
      <button
        type="button"
        className="btn btn-secondary"
        onClick={async () => {
          await send("/api/notifications/read-all");
          window.location.reload();
        }}
      >
        Mark all read
      </button>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={item.read ? "note" : "note unread"}
          disabled={pending === item.id}
          onClick={async () => {
            setPending(item.id);
            await send(`/api/notifications/${item.id}/read`).catch(() => undefined);
            window.location.href = item.taskId ? `/tasks/${item.taskId}` : item.projectId ? `/projects/${item.projectId}` : "/notifications";
          }}
        >
          <strong className="title">{item.title}</strong>
          <div>{item.body}</div>
          <div className="meta">{formatDateTimeKL(new Date(item.createdAt))}</div>
        </button>
      ))}
    </div>
  );
}
