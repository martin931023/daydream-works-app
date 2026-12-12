"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, send } from "./api";

export function NewCodeForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="panel"
      data-testid="code-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const form = new FormData(event.currentTarget);
        try {
          await send("/api/project-codes", {
            body: { code: form.get("code"), name: form.get("name") },
          });
          event.currentTarget.reset();
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Add a project code</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field"><span>Code</span><input name="code" placeholder="26-CC-009" required /></label>
      <label className="field"><span>Name</span><input name="name" required /></label>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Add code"}</button>
    </form>
  );
}

export function CodeRow({
  id,
  code,
  name,
  active,
  readOnly = false,
}: {
  id: string;
  code: string | null;
  name: string;
  active: boolean;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!editing || readOnly) {
    return (
      <div className="code-row">
        <div>
          {code ? <strong className="code-mark">{code}</strong> : <span className="muted">No code</span>}
          <span className="code-name">{name}</span>
          {active ? null : <span className="pill">Inactive</span>}
        </div>
        {readOnly ? null : <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>Edit</button>}
      </div>
    );
  }
  return (
    <form
      className="code-row"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        const form = new FormData(event.currentTarget);
        try {
          await send(`/api/project-codes/${id}`, {
            method: "PATCH",
            body: {
              code: form.get("code"),
              name: form.get("name"),
              active: form.get("active") === "1",
            },
          });
          setEditing(false);
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        }
      }}
    >
      <label className="field"><span>Code</span><input name="code" defaultValue={code ?? ""} required /></label>
      <label className="field"><span>Name</span><input name="name" defaultValue={name} required /></label>
      <label className="check">
        <input type="checkbox" name="active" value="1" defaultChecked={active} />
        <span>Active</span>
      </label>
      {error ? <p className="banner error">{error}</p> : null}
      <button className="btn btn-primary" type="submit">Save</button>
      <button className="btn btn-quiet" type="button" onClick={() => setEditing(false)}>Cancel</button>
    </form>
  );
}
