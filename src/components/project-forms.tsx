"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTaskRefresh } from "./task-refresh";
import { FILE_TOO_LARGE_MESSAGE, MAX_FILE_LABEL, fileTooLarge } from "@/lib/files/limits";
import { parseLatLng } from "@/lib/geo";
import { PROJECT_COLOURS } from "@/lib/colour";
import { PROJECT_TYPES } from "@/lib/labels";
import { ApiError, send } from "./api";
import { labelRole, labelState, labelType } from "./display";

type Person = { id: string; name: string; role?: string };

function coord(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function NewProjectForm({
  managers,
  staff,
  currentUserId,
  lockManager,
}: {
  managers: Person[];
  staff: Person[];
  currentUserId: string;
  lockManager: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setPending(true);
        const form = new FormData(event.currentTarget);
        try {
          const data = await send("/api/projects", {
            body: {
              name: form.get("name"),
              projectManagerId: form.get("projectManagerId"),
              code: form.get("code") || undefined,
              clientName: form.get("clientName") || undefined,
              siteAddress: form.get("siteAddress") || undefined,
              type: form.get("type"),
              brief: form.get("brief") || undefined,
              targetCompletionDate: form.get("targetCompletionDate") || undefined,
              teamMemberIds: form.getAll("teamMemberIds"),
            },
          });
          window.location.assign(`/projects/${data.id}`);
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
          setPending(false);
        }
      }}
    >
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Project name</span>
        <input name="name" required />
      </label>
      <label className="field">
        <span>Project manager</span>
        <select name="projectManagerId" defaultValue={currentUserId} disabled={lockManager}>
          {managers.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
      {lockManager ? <input type="hidden" name="projectManagerId" value={currentUserId} /> : null}
      <label className="field">
        <span>Project type</span>
        <select name="type" defaultValue="RETAIL_INTERIOR">
          {PROJECT_TYPES.map((type) => (
            <option key={type} value={type}>{labelType(type)}</option>
          ))}
        </select>
      </label>
      <details>
        <summary>More details</summary>
        <label className="field"><span>Code</span><input name="code" /></label>
        <label className="field"><span>Client name</span><input name="clientName" /></label>
        <label className="field"><span>Site address</span><input name="siteAddress" /></label>
        <label className="field"><span>Brief</span><textarea name="brief" /></label>
        <label className="field"><span>Target completion (DD/MM/YYYY)</span><input name="targetCompletionDate" type="date" suppressHydrationWarning /></label>
        <fieldset className="field">
          <legend>Team</legend>
          {staff.map((person) => (
            <label key={person.id} className="check">
              <input type="checkbox" name="teamMemberIds" value={person.id} />
              <span>{person.name}{person.role ? ` · ${labelRole(person.role)}` : ""}</span>
            </label>
          ))}
        </fieldset>
      </details>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create project"}
      </button>
    </form>
  );
}

export function NewTaskForm({ projectId, people, defaultReviewerId }: { projectId: string; people: Person[]; defaultReviewerId: string }) {
  const refresh = useTaskRefresh();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [review, setReview] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setPending(true);
        const formEl = event.currentTarget;
        const form = new FormData(formEl);
        const checklist = String(form.get("checklist") || "")
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);
        try {
          await send("/api/tasks", {
            body: {
              projectId,
              title: form.get("title"),
              ownerId: form.get("ownerId"),
              dueDate: form.get("dueDate"),
              description: form.get("description") || undefined,
              checklist,
              priority: form.get("priority") || "NORMAL",
              reviewRequired: review,
              reviewerId: review ? form.get("reviewerId") || defaultReviewerId : undefined,
            },
          });
          formEl.reset();
          setReview(false);
          refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Add a task</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Task title</span>
        <input name="title" required />
      </label>
      <label className="field">
        <span>Accountable owner</span>
        <select name="ownerId" required defaultValue="">
          <option value="" disabled>Choose one person</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Due date (DD/MM/YYYY)</span>
        <input name="dueDate" type="date" suppressHydrationWarning required />
      </label>
      <details>
        <summary>More details</summary>
        <label className="field"><span>Description</span><textarea name="description" /></label>
        <label className="field">
          <span>Checklist</span>
          <textarea name="checklist" placeholder="One step per line" />
        </label>
        <label className="field">
          <span>Priority</span>
          <select name="priority" defaultValue="NORMAL">
            <option value="LOW">Low</option>
            <option value="NORMAL">Normal</option>
            <option value="HIGH">High</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={review} onChange={(event) => setReview(event.target.checked)} />
          <span>Review required</span>
        </label>
        {review ? (
          <label className="field">
            <span>Reviewer</span>
            <select name="reviewerId" defaultValue={defaultReviewerId}>
              {people.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </label>
        ) : null}
      </details>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add task"}
      </button>
    </form>
  );
}

export function ProjectInfoForm({
  project,
  managers,
  canChangeManager,
}: {
  project: {
    id: string;
    name: string;
    code: string | null;
    clientName: string | null;
    siteAddress: string | null;
    colour?: string;
    siteLatitude?: number | null;
    siteLongitude?: number | null;
    siteRadiusM?: number;
    type: string;
    brief: string | null;
    targetCompletionDate: string | null;
    state: string;
    projectManagerId: string;
  };
  managers: Person[];
  canChangeManager: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      id={`site-pin-${project.id}`}
      className="panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        setMessage(null);
        const form = new FormData(event.currentTarget);
        const pin = String(form.get("sitePin") ?? "").trim();
        const parsed = pin ? parseLatLng(pin) : null;
        if (pin && !parsed) {
          setError("Paste coordinates or a maps link that includes the latitude and longitude.");
          setPending(false);
          return;
        }
        try {
          await send(`/api/projects/${project.id}`, {
            method: "PATCH",
            body: {
              name: form.get("name"),
              projectManagerId: form.get("projectManagerId"),
              code: form.get("code") ?? "",
              clientName: form.get("clientName") ?? "",
              siteAddress: form.get("siteAddress") ?? "",
              colour: form.get("colour"),
              siteLatitude: parsed ? parsed.lat : coord(form.get("siteLatitude")),
              siteLongitude: parsed ? parsed.lng : coord(form.get("siteLongitude")),
              siteRadiusM: Number(form.get("siteRadiusM") || 300),
              type: form.get("type"),
              brief: form.get("brief") ?? "",
              targetCompletionDate: form.get("targetCompletionDate") ?? "",
              state: form.get("state"),
            },
          });
          setMessage("Project saved.");
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Edit project</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      {message ? <p className="banner success" role="status">{message}</p> : null}
      <label className="field"><span>Project name</span><input name="name" defaultValue={project.name} required /></label>
      <label className="field">
        <span>State</span>
        <select name="state" defaultValue={project.state}>
          {["ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"].map((state) => (
            <option key={state} value={state}>{labelState(state)}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Project manager</span>
        <select name="projectManagerId" defaultValue={project.projectManagerId} disabled={!canChangeManager}>
          {managers.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
      {!canChangeManager ? <input type="hidden" name="projectManagerId" value={project.projectManagerId} /> : null}
      <label className="field">
        <span>Project type</span>
        <select name="type" defaultValue={project.type}>
          {PROJECT_TYPES.map((type) => (
            <option key={type} value={type}>{labelType(type)}</option>
          ))}
        </select>
      </label>
      <label className="field"><span>Code</span><input name="code" defaultValue={project.code ?? ""} /></label>
      <label className="field"><span>Client name</span><input name="clientName" defaultValue={project.clientName ?? ""} /></label>
      <label className="field"><span>Site address</span><input name="siteAddress" defaultValue={project.siteAddress ?? ""} /></label>
      <label className="field">
        <span>Colour</span>
        <select name="colour" defaultValue={project.colour ?? "terra"}>
          {PROJECT_COLOURS.map((colour) => (
            <option key={colour.id} value={colour.id}>{colour.label}</option>
          ))}
        </select>
      </label>
      <label className="field"><span>Site latitude</span><input name="siteLatitude" defaultValue={project.siteLatitude ?? ""} /></label>
      <label className="field"><span>Site longitude</span><input name="siteLongitude" defaultValue={project.siteLongitude ?? ""} /></label>
      <label className="field"><span>Site radius (metres)</span><input name="siteRadiusM" type="number" min={50} max={5000} defaultValue={project.siteRadiusM ?? 300} /></label>
      <label className="field"><span>Or paste coordinates / a maps link</span><input name="sitePin" placeholder="3.1490, 101.7133" /></label>
      <button type="button" className="btn btn-secondary" onClick={() => {
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition((pos) => {
          const form = document.getElementById(`site-pin-${project.id}`);
          if (!(form instanceof HTMLFormElement)) return;
          const lat = form.elements.namedItem("siteLatitude");
          const lng = form.elements.namedItem("siteLongitude");
          if (lat instanceof HTMLInputElement) lat.value = String(pos.coords.latitude);
          if (lng instanceof HTMLInputElement) lng.value = String(pos.coords.longitude);
        });
      }}>Use my current location</button>
      <label className="field"><span>Brief</span><textarea name="brief" defaultValue={project.brief ?? ""} /></label>
      <label className="field"><span>Target completion (DD/MM/YYYY)</span><input name="targetCompletionDate" type="date" suppressHydrationWarning defaultValue={project.targetCompletionDate ?? ""} /></label>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save project"}</button>
    </form>
  );
}

export function CoverForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        const form = new FormData(event.currentTarget);
        try {
          await send(`/api/projects/${projectId}/cover`, { body: form });
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        }
      }}
    >
      <h2>Cover image</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field"><span>Image</span><input name="file" type="file" accept="image/*" required /></label>
      <button className="btn btn-secondary" type="submit">Upload cover</button>
    </form>
  );
}

export function MemberControls({
  projectId,
  candidates,
  members,
}: {
  projectId: string;
  candidates: Person[];
  members: Person[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="panel">
      <h2>Team</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <ul className="people">
        {members.map((person) => (
          <li key={person.id} className="person">
            <span>{person.name}</span>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={async () => {
                setError(null);
                try {
                  await send(`/api/projects/${projectId}/members/${person.id}`, { method: "DELETE" });
                  router.refresh();
                } catch (err) {
                  setError(err instanceof ApiError ? err.message : "Something went wrong.");
                }
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {candidates.length ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            const form = new FormData(event.currentTarget);
            try {
              await send(`/api/projects/${projectId}/members`, { body: { userId: form.get("userId") } });
              router.refresh();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Something went wrong.");
            }
          }}
        >
          <label className="field">
            <span>Add someone</span>
            <select name="userId" defaultValue={candidates[0]?.id}>
              {candidates.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </label>
          <button className="btn btn-secondary" type="submit">Add to team</button>
        </form>
      ) : null}
    </div>
  );
}

export function MilestoneForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        const formEl = event.currentTarget;
        const form = new FormData(formEl);
        try {
          await send(`/api/projects/${projectId}/milestones`, {
            body: { title: form.get("title"), date: form.get("date") },
          });
          formEl.reset();
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        }
      }}
    >
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field"><span>Milestone</span><input name="title" required placeholder="Design submission" /></label>
      <label className="field"><span>Date (DD/MM/YYYY)</span><input name="date" type="date" suppressHydrationWarning required /></label>
      <button className="btn btn-secondary" type="submit">Add milestone</button>
    </form>
  );
}

export function DeleteMilestoneButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={async () => {
        await send(`/api/milestones/${id}`, { method: "DELETE" });
        router.refresh();
      }}
    >
      Remove
    </button>
  );
}

export function FileUploadForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        const form = event.currentTarget;
        const chosen = new FormData(form).getAll("file").filter((item): item is File => item instanceof File);
        if (chosen.some((file) => fileTooLarge(file.size))) {
          setError(FILE_TOO_LARGE_MESSAGE);
          return;
        }
        setPending(true);
        try {
          await send(`/api/projects/${projectId}/files`, { body: new FormData(form) });
          form.reset();
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>Upload a file</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Category</span>
        <select name="category" defaultValue="REFERENCES">
          <option value="REFERENCES">References</option>
          <option value="DRAWINGS_ARTWORK">Drawings & Artwork</option>
          <option value="PRODUCTION_FILES">Production Files</option>
          <option value="SITE_PHOTOS">Site Photos</option>
        </select>
      </label>
      <label className="field"><span>Title</span><input name="title" placeholder="Optional" /></label>
      <label className="field"><span>Note</span><input name="note" placeholder="Optional" /></label>
      <label className="field">
        <span>File</span>
        <input name="file" type="file" required />
      </label>
      <p className="muted">Maximum size is {MAX_FILE_LABEL}.</p>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Uploading…" : "Upload file"}</button>
    </form>
  );
}

export function RevisionForm({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        const form = event.currentTarget;
        const chosen = new FormData(form).getAll("file").filter((item): item is File => item instanceof File);
        if (chosen.some((file) => fileTooLarge(file.size))) {
          setError(FILE_TOO_LARGE_MESSAGE);
          return;
        }
        setPending(true);
        try {
          await send(`/api/documents/${documentId}/revisions`, { body: new FormData(form) });
          form.reset();
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field"><span>New revision</span><input name="file" type="file" required /></label>
      <p className="muted">Maximum size is {MAX_FILE_LABEL}.</p>
      <label className="field"><span>Note</span><input name="note" placeholder="Optional" /></label>
      <button className="btn btn-secondary" type="submit" disabled={pending}>
        {pending ? "Uploading…" : "Upload new revision"}
      </button>
    </form>
  );
}

export function ApproveButton({ revisionId }: { revisionId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <span>
      <button
        type="button"
        className="btn btn-primary"
        data-testid="approve-revision"
        disabled={pending}
        onClick={async () => {
          setError(null);
          setPending(true);
          try {
            await send(`/api/revisions/${revisionId}/approve`);
            router.refresh();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Something went wrong.");
            setPending(false);
          }
        }}
      >
        {pending ? "Approving…" : "Approve for production"}
      </button>
      {error ? <span className="error" role="alert"> {error}</span> : null}
    </span>
  );
}
