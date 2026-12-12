"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LEAVE_TYPES, LEAVE_TYPE_LABEL } from "@/lib/labels";
import { ApiError, send } from "./api";

type Person = { id: string; name: string };
type EditableLeave = {
  id: string;
  userId: string;
  userName: string;
  startDate: string;
  endDate: string;
  type: string;
  typeLabel: string;
  halfDay: boolean;
  note: string | null;
};

export function LeavePanel({
  people,
  currentUserId,
  isDirector,
  leaves,
}: {
  people: Person[];
  currentUserId: string;
  isDirector: boolean;
  leaves: EditableLeave[];
}) {
  return (
    <div className="stack">
      <AddLeaveForm people={people} currentUserId={currentUserId} isDirector={isDirector} />
      {leaves.length > 0 ? (
        <section className="section">
          <h2>Leave you can change</h2>
          <div className="stack">
            {leaves.map((leave) => (
              <LeaveRow key={leave.id} leave={leave} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function AddLeaveForm({
  people,
  currentUserId,
  isDirector,
}: {
  people: Person[];
  currentUserId: string;
  isDirector: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="panel"
      data-testid="leave-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setPending(true);
        const form = event.currentTarget;
        const data = new FormData(form);
        try {
          await send("/api/leave", {
            body: {
              userId: isDirector ? data.get("userId") : currentUserId,
              startDate: data.get("startDate"),
              endDate: data.get("endDate"),
              type: data.get("type"),
              halfDay: data.get("halfDay") === "on",
              note: data.get("note") || undefined,
            },
          });
          form.reset();
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Add leave</h2>
      <p className="lede">Everyone can see that you are away. Only you and a director see the type and note.</p>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      {isDirector ? (
        <label className="field">
          <span>Person</span>
          <select name="userId" defaultValue={currentUserId}>
            {people.map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="field">
        <span>Start date (DD/MM/YYYY)</span>
        <input name="startDate" type="date" suppressHydrationWarning required />
      </label>
      <label className="field">
        <span>End date (DD/MM/YYYY)</span>
        <input name="endDate" type="date" suppressHydrationWarning required />
      </label>
      <label className="field">
        <span>Type</span>
        <select name="type" defaultValue="ANNUAL">
          {LEAVE_TYPES.map((type) => (
            <option key={type} value={type}>{LEAVE_TYPE_LABEL[type]}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input name="halfDay" type="checkbox" />
        <span>Half day (one day only)</span>
      </label>
      <label className="field">
        <span>Note</span>
        <input name="note" placeholder="Optional" />
      </label>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add leave"}
      </button>
    </form>
  );
}

function LeaveRow({ leave }: { leave: EditableLeave }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const range =
    leave.startDate === leave.endDate
      ? leave.startDate
      : `${leave.startDate} to ${leave.endDate}`;
  return (
    <article className="panel">
      <p>
        <strong className="title">{leave.userName}</strong>
      </p>
      <p className="meta">
        {range}
        {leave.halfDay ? " · Half day" : ""} · {leave.typeLabel}
        {leave.note ? ` · ${leave.note}` : ""}
      </p>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <div className="actions">
        <button
          type="button"
          className="btn btn-danger"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setError(null);
            try {
              await send(`/api/leave/${leave.id}`, { method: "DELETE" });
              router.refresh();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Something went wrong.");
              setPending(false);
            }
          }}
        >
          Delete
        </button>
      </div>
      <details>
        <summary>Edit</summary>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            setPending(true);
            const data = new FormData(event.currentTarget);
            try {
              await send(`/api/leave/${leave.id}`, {
                method: "PATCH",
                body: {
                  startDate: data.get("startDate"),
                  endDate: data.get("endDate"),
                  type: data.get("type"),
                  halfDay: data.get("halfDay") === "on",
                  note: data.get("note") || undefined,
                },
              });
              router.refresh();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Something went wrong.");
              setPending(false);
            }
          }}
        >
          <label className="field">
            <span>Start date (DD/MM/YYYY)</span>
            <input name="startDate" type="date" suppressHydrationWarning required defaultValue={leave.startDate} />
          </label>
          <label className="field">
            <span>End date (DD/MM/YYYY)</span>
            <input name="endDate" type="date" suppressHydrationWarning required defaultValue={leave.endDate} />
          </label>
          <label className="field">
            <span>Type</span>
            <select name="type" defaultValue={leave.type}>
              {LEAVE_TYPES.map((type) => (
                <option key={type} value={type}>{LEAVE_TYPE_LABEL[type]}</option>
              ))}
            </select>
          </label>
          <label className="check">
            <input name="halfDay" type="checkbox" defaultChecked={leave.halfDay} />
            <span>Half day (one day only)</span>
          </label>
          <label className="field">
            <span>Note</span>
            <input name="note" defaultValue={leave.note ?? ""} />
          </label>
          <button className="btn btn-secondary" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save leave"}
          </button>
        </form>
      </details>
    </article>
  );
}
