"use client";

import { useState } from "react";
import { useTaskRefresh } from "./task-refresh";
import { FILE_TOO_LARGE_MESSAGE, MAX_FILE_LABEL, fileTooLarge } from "@/lib/files/limits";
import { ApiError, send } from "./api";
import { rememberDone } from "./done-toast";
import { labelPriority } from "./display";

type Person = { id: string; name: string };

export function TaskActions({
  taskId,
  status,
  reviewRequired,
  canUpdate,
  canReview,
  canResolve,
  openBlocker,
  taskTitle,
}: {
  taskId: string;
  status: string;
  reviewRequired: boolean;
  canUpdate: boolean;
  canReview: boolean;
  canResolve: boolean;
  openBlocker: { id: string; reason: string; helpFrom: string | null; raisedBy: string } | null;
  taskTitle: string;
}) {
  return (
    <div className="stack">
      {openBlocker ? (
        <div className="callout" data-testid="open-blocker">
          <strong>Blocked.</strong>
          <p>{openBlocker.reason}</p>
          {openBlocker.helpFrom ? <p>Who can help: {openBlocker.helpFrom}</p> : null}
          <p className="meta">Raised by {openBlocker.raisedBy}</p>
          {canResolve ? <ResolveButton taskId={taskId} blockerId={openBlocker.id} /> : null}
        </div>
      ) : null}
      <div className="actions">
        {canUpdate && status === "TODO" ? (
          <SimpleButton url={`/api/tasks/${taskId}/start`} label="Start work" testId="start-work" />
        ) : null}
        {canUpdate ? <UpdateForm taskId={taskId} reviewRequired={reviewRequired} /> : null}
        {canUpdate && status !== "NEEDS_REVIEW" ? (
          <SimpleButton
            url={`/api/tasks/${taskId}/submit`}
            label={reviewRequired ? "Submit for review" : "Mark done"}
            testId={reviewRequired ? "submit-review" : "mark-done"}
            body={{}}
            doneTitle={reviewRequired ? undefined : taskTitle}
            taskId={taskId}
          />
        ) : null}
        {canUpdate && !openBlocker ? <BlockerForm taskId={taskId} /> : null}
      </div>
      {canReview ? <ReviewForm taskId={taskId} /> : null}
    </div>
  );
}

export function SimpleButton({
  url,
  label,
  testId,
  body,
  doneTitle,
  taskId,
}: {
  url: string;
  label: string;
  testId?: string;
  body?: unknown;
  doneTitle?: string;
  taskId?: string;
}) {
  const refresh = useTaskRefresh();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <button
        type="button"
        className="btn btn-primary"
        data-testid={testId}
        disabled={pending}
        onClick={async () => {
          setError(null);
          setPending(true);
          try {
            await send(url, { body: body ?? {} });
            if (doneTitle && taskId) rememberDone(taskId, doneTitle);
            refresh();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Something went wrong.");
          } finally {
            setPending(false);
          }
        }}
      >
        {pending ? "Saving…" : label}
      </button>
      {error ? <span className="error" role="alert"> {error}</span> : null}
    </span>
  );
}

export function UpdateForm({ taskId, reviewRequired, compact = false }: { taskId: string; reviewRequired: boolean; compact?: boolean }) {
  const refresh = useTaskRefresh();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  if (!open) {
    return (
      <span>
        {message ? <span className="banner success" role="status">{message}</span> : null}
        <button type="button" className={compact ? "post-link" : "btn btn-secondary"} onClick={() => setOpen(true)}>
          {compact ? <>Post update
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" aria-hidden="true">
              <path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="4" />
            </svg>
          </> : "Update progress"}
        </button>
      </span>
    );
  }
  return (
    <form
      className="panel"
      data-testid="update-form"
      style={{ flexBasis: "100%" }}
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        const form = event.currentTarget;
        const data = new FormData(form);
        const note = String(data.get("note") || "").trim();
        const files = data.getAll("file").filter((item): item is File => item instanceof File && item.size > 0);
        if (!note && files.length === 0) {
          setError("Add a note or a file so the team knows what changed.");
          return;
        }
        if (files.some((file) => fileTooLarge(file.size))) {
          setError(FILE_TOO_LARGE_MESSAGE);
          return;
        }
        setPending(true);
        try {
          await send(`/api/tasks/${taskId}/updates`, { body: data });
          setMessage("Update posted.");
          setOpen(false);
          refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Update progress</h2>
      <p className="lede">A note or a photo is enough. This is the daily update.</p>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>What changed?</span>
        <textarea name="note" data-testid="update-note" placeholder="For example: sample board sent to the PM." />
      </label>
      <p className="muted">Maximum size is {MAX_FILE_LABEL}.</p>
      <div className="actions">
        <label className="file-btn">
          Add a photo
          <input data-testid="update-photo" type="file" name="file" accept="image/*" />
        </label>
        <label className="file-btn">
          Take a photo
          <input data-testid="update-camera" type="file" name="file" accept="image/*" capture="environment" />
        </label>
        <label className="file-btn">
          Add a file
          <input data-testid="update-file" type="file" name="file" accept=".jpg,.jpeg,.png,.webp,.gif,.heic,.pdf,.zip,.ai,.psd,.svg,.txt,.csv,.doc,.docx" />
        </label>
      </div>
      <label className="field" style={{ marginTop: 12 }}>
        <span>Status</span>
        <select name="status" defaultValue="">
          <option value="">Leave as it is</option>
          <option value="TODO">To do</option>
          <option value="DOING">Doing</option>
          {reviewRequired ? null : <option value="DONE">Done</option>}
        </select>
      </label>
      <div className="actions">
        <button className="btn btn-primary" type="submit" data-testid="update-submit" disabled={pending}>
          {pending ? "Posting…" : "Post update"}
        </button>
        <button className="btn btn-quiet" type="button" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function BlockerForm({ taskId }: { taskId: string }) {
  const refresh = useTaskRefresh();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
        I&apos;m blocked
      </button>
    );
  }
  return (
    <form
      className="panel"
      data-testid="blocker-form"
      style={{ flexBasis: "100%" }}
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setPending(true);
        const form = new FormData(event.currentTarget);
        try {
          await send(`/api/tasks/${taskId}/block`, {
            body: { reason: form.get("reason"), helpFrom: form.get("helpFrom") || undefined },
          });
          setOpen(false);
          refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
          setPending(false);
        }
      }}
    >
      <h2>I&apos;m blocked</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>What is stopping you?</span>
        <textarea name="reason" data-testid="blocker-reason" required minLength={3} />
      </label>
      <label className="field">
        <span>Who can help?</span>
        <input name="helpFrom" data-testid="blocker-help" placeholder="Optional" />
      </label>
      <div className="actions">
        <button className="btn btn-danger" type="submit" data-testid="blocker-submit" disabled={pending}>
          {pending ? "Sending…" : "Flag blocker"}
        </button>
        <button className="btn btn-quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

function ResolveButton({ taskId, blockerId }: { taskId: string; blockerId: string }) {
  const refresh = useTaskRefresh();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <label className="field">
        <span>Resolution note</span>
        <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" />
      </label>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <button
        type="button"
        className="btn btn-secondary"
        data-testid="resolve-blocker"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          try {
            await send(`/api/tasks/${taskId}/blockers/${blockerId}/resolve`, { body: { note } });
            refresh();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Something went wrong.");
            setPending(false);
          }
        }}
      >
        {pending ? "Saving…" : "Resolve blocker"}
      </button>
    </div>
  );
}

function ReviewForm({ taskId }: { taskId: string }) {
  const refresh = useTaskRefresh();
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function decide(decision: "approve" | "changes") {
    setError(null);
    if (decision === "changes" && comment.trim().length === 0) {
      setError("Add a comment so they know what to change.");
      return;
    }
    setPending(true);
    try {
      await send(`/api/tasks/${taskId}/review`, { body: { decision, comment } });
      refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
      setPending(false);
    }
  }
  return (
    <div className="panel">
      <h2>Review</h2>
      <p className="lede">Approving the task does not release files for production.</p>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Comment</span>
        <textarea data-testid="review-comment" value={comment} onChange={(event) => setComment(event.target.value)} />
      </label>
      <div className="actions">
        <button type="button" className="btn btn-primary" data-testid="review-approve" disabled={pending} onClick={() => decide("approve")}>
          Approve
        </button>
        <button type="button" className="btn btn-secondary" data-testid="review-changes" disabled={pending} onClick={() => decide("changes")}>
          Request changes
        </button>
      </div>
    </div>
  );
}

export function Checklist({
  taskId,
  items,
  canToggle,
}: {
  taskId: string;
  items: { id: string; label: string; done: boolean }[];
  canToggle: boolean;
}) {
  const refresh = useTaskRefresh();
  if (items.length === 0) return null;
  return (
    <section className="section">
      <h2>Checklist</h2>
      <ul className="checklist">
        {items.map((item) => (
          <li key={item.id}>
            <label className="check">
              <input
                type="checkbox"
                checked={item.done}
                disabled={!canToggle}
                onChange={async (event) => {
                  await send(`/api/tasks/${taskId}/checklist/${item.id}`, { body: { done: event.target.checked } });
                  refresh();
                }}
              />
              <span style={{ textDecoration: item.done ? "line-through" : undefined }}>{item.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TaskEditor({
  taskId,
  title,
  description,
  ownerId,
  dueDate,
  priority,
  reviewRequired,
  reviewerId,
  people,
  projectManagerId,
}: {
  taskId: string;
  title: string;
  description: string | null;
  ownerId: string;
  dueDate: string;
  priority: string;
  reviewRequired: boolean;
  reviewerId: string | null;
  people: Person[];
  projectManagerId: string;
}) {
  const refresh = useTaskRefresh();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [review, setReview] = useState(reviewRequired);
  return (
    <details className="panel">
      <summary>Change owner or due date</summary>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);
          setPending(true);
          const form = new FormData(event.currentTarget);
          try {
            await send(`/api/tasks/${taskId}`, {
              method: "PATCH",
              body: {
                title: form.get("title"),
                description: form.get("description"),
                ownerId: form.get("ownerId"),
                dueDate: form.get("dueDate"),
                priority: form.get("priority"),
                reviewRequired: form.get("reviewRequired") === "on",
                reviewerId: form.get("reviewerId") || projectManagerId,
                newChecklistItem: String(form.get("newChecklistItem") || "").trim() || undefined,
              },
            });
            refresh();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Something went wrong.");
          } finally {
            setPending(false);
          }
        }}
      >
        {error ? <p className="banner error" role="alert">{error}</p> : null}
        <label className="field">
          <span>Title</span>
          <input name="title" defaultValue={title} required />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea name="description" defaultValue={description ?? ""} />
        </label>
        <label className="field">
          <span>Accountable owner</span>
          <select name="ownerId" defaultValue={ownerId}>
            {people.map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Due date (DD/MM/YYYY)</span>
          <input name="dueDate" type="date" suppressHydrationWarning defaultValue={dueDate} required />
        </label>
        <label className="field">
          <span>Priority</span>
          <select name="priority" defaultValue={priority}>
            <option value="LOW">{labelPriority("LOW")}</option>
            <option value="NORMAL">{labelPriority("NORMAL")}</option>
            <option value="HIGH">{labelPriority("HIGH")}</option>
          </select>
        </label>
        <label className="check">
          <input name="reviewRequired" type="checkbox" checked={review} onChange={(event) => setReview(event.target.checked)} />
          <span>Review required</span>
        </label>
        {review ? (
          <label className="field">
            <span>Reviewer</span>
            <select name="reviewerId" defaultValue={reviewerId || projectManagerId}>
              {people.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span>Add a checklist item</span>
          <input name="newChecklistItem" />
        </label>
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save task details"}
        </button>
        <p className="muted">Assignment and due date changes are kept in the history. Priority: {labelPriority(priority)}.</p>
      </form>
    </details>
  );
}
