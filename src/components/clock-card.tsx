"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, send } from "./api";
import { formatDistance } from "@/lib/geo";

type ProjectOption = {
  code?: string | null;
  id: string;
  name: string;
  colour: string;
  initials: string;
  siteAddress: string | null;
  managerName?: string;
};

type OpenEntry = {
  id: string;
  projectName: string;
  projectColour: string;
  projectInitials: string;
  siteAddress: string | null;
  clockInLabel: string;
  paidLabel: string;
  onBreak: boolean;
  farFromSite: boolean;
  inNoLocation: boolean;
};

type Suggestion = {
  id: string;
  name: string;
  colour: string;
  initials: string;
  siteAddress: string | null;
  taskTitle: string;
} | null;

function asOpen(row: Record<string, unknown>): OpenEntry {
  return {
    id: String(row.id),
    projectName: String(row.projectName ?? ""),
    projectColour: String(row.projectColour ?? ""),
    projectInitials: String(row.projectInitials ?? ""),
    siteAddress: typeof row.siteAddress === "string" ? row.siteAddress : null,
    clockInLabel: String(row.clockInLabel ?? ""),
    paidLabel: String(row.paidLabel ?? ""),
    onBreak: Boolean(row.onBreak),
    farFromSite: Boolean(row.farFromSite),
    inNoLocation: Boolean(row.inNoLocation),
  };
}

export function ClockCard({
  open,
  suggestion,
  projects,
}: {
  open: OpenEntry | null;
  suggestion: Suggestion;
  projects: ProjectOption[];
}) {
  const router = useRouter();
  const [live, setLive] = useState(open);
  useEffect(() => {
    setLive(open);
  }, [open]);
  const [sheet, setSheet] = useState(false);
  const [projectId, setProjectId] = useState(
    projects.find((option) => option.id === suggestion?.id)?.id ?? projects[0]?.id ?? "",
  );
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<{ far: boolean; distanceM: number | null; noLocation: boolean; managerName: string; siteAddress: string | null } | null>(null);
  const [point, setPoint] = useState<{ latitude: number | null; longitude: number | null; locationUnavailable: boolean }>({
    latitude: null,
    longitude: null,
    locationUnavailable: true,
  });
  const project = projects.find((item) => item.id === projectId) ?? null;
  const [choosing, setChoosing] = useState(false);

  async function locate() {
    if (!navigator.geolocation) return { latitude: null, longitude: null, locationUnavailable: true };
    return new Promise<{ latitude: number | null; longitude: number | null; locationUnavailable: boolean }>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, locationUnavailable: false }),
        () => resolve({ latitude: null, longitude: null, locationUnavailable: true }),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
      );
    });
  }

  async function openSheet() {
    setError(null);
    setPending(true);
    const here = await locate();
    setPoint(here);
    await previewSite(projectId, here);
  }

  async function previewSite(id: string, location: typeof point) {
    setError(null);
    setPending(true);
    setPreview(null);
    try {
      const result = await send("/api/clock/preview", { body: { projectId: id, ...location } });
      setPreview({
        far: Boolean(result.far),
        distanceM: typeof result.distanceM === "number" ? result.distanceM : null,
        noLocation: Boolean(result.noLocation),
        managerName: String(result.managerName ?? "your project manager"),
        siteAddress: typeof result.siteAddress === "string" ? result.siteAddress : null,
      });
      setProjectId(id);
      setSheet(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  async function submitIn() {
    setPending(true);
    setError(null);
    try {
      const created = await send("/api/clock", { body: { projectId, ...point, farReason: reason, note } });
      setLive(asOpen(created));
      setSheet(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  async function act(url: string, body: unknown) {
    setPending(true);
    setError(null);
    const here = await locate();
    try {
      const updated = await send(url, { body: { ...(body as object), ...here } });
      setLive(updated.clockOutAt ? null : asOpen(updated));
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  if (!projects.length && !live) return null;

  return (
    <div className={live ? "attendance active-shift" : "attendance"}>
    <section className="clock-card" data-testid="clock-card">
      {error && !sheet ? <p className="banner error" role="alert">{error}</p> : null}
      {live ? (
        <>
          <div className="ck-top">
            <span className="ck-k">On site</span>
            <span className="live"><i /> Clocked in</span>
          </div>
          <h2>{live.projectName}</h2>
          <p className="since" suppressHydrationWarning>Since {live.clockInLabel} · {live.paidLabel}</p>
          {live.inNoLocation ? <p className="flagline">No location</p> : null}
          {live.farFromSite ? <p className="flagline">Flagged far from site</p> : null}
          <div className="ck-row">
            <button type="button" className="ck-sec" disabled={pending} onClick={() => act(`/api/clock/${live.id}/break`, { action: live.onBreak ? "end" : "start" })}>
              {live.onBreak ? "End break" : "Start break"}
            </button>
            <button type="button" className="ck-btn" disabled={pending} onClick={() => act(`/api/clock/${live.id}/out`, {})}>Clock out</button>
          </div>
        </>
      ) : (
        <>
          <div className="ck-top">
            <span className="ck-k">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="3" />
              </svg>
              Site attendance
            </span>
            {projects.length > 1 ? (
              <button className="site-change" type="button" aria-expanded={choosing} disabled={pending} onClick={() => setChoosing(!choosing)}>
                {choosing ? "Done" : "Change"}
                <svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none"><path d={choosing ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg>
              </button>
            ) : null}
          </div>
          <div className="site-choice">
            {choosing || !project ? (
              <label className="field">
                <span>Project</span>
                <select value={projectId} disabled={pending} onChange={(event) => { setProjectId(event.target.value); setReason(""); }}>
                  {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
            ) : (
              <div className="attendance-name"><strong>{project.name}</strong>{project.code && <small>{project.code}</small>}</div>
            )}
            <button type="button" className="ck-btn" data-testid="clock-in" disabled={pending || !project} onClick={openSheet}>
              {pending && !sheet ? "Checking…" : "Clock in"}
            </button>
          </div>
          {choosing && project?.siteAddress && <p className="ck-note">{project.siteAddress}</p>}
        </>
      )}
      {sheet ? (
        <div className="sheet-wrap" role="dialog" aria-label="Clock in">
          <button type="button" className="scrim" aria-label="Close" disabled={pending} onClick={() => setSheet(false)} />
          <div className="sheet">
            <div className="sh-head">
              <h2>Clock in</h2>
              <button type="button" className="sh-x" disabled={pending} onClick={() => setSheet(false)} aria-label="Close">×</button>
            </div>
            <label className="field">
              <span>Project</span>
              <select aria-label="Project" value={projectId} disabled={pending} onChange={(event) => {
                setReason("");
                void previewSite(event.target.value, point);
              }}>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            {preview?.siteAddress && !preview.far && <p className="ck-note">{preview.siteAddress}</p>}
            {preview?.noLocation ? <p className="flagline" data-testid="no-location">No location. You can still clock in.</p> : null}
            {preview?.far ? (
              <p className="loc-warn" data-testid="far-warning">
                You are {preview.distanceM !== null ? formatDistance(preview.distanceM) : "outside the radius"} from the site.
                {preview.siteAddress ? ` Site address: ${preview.siteAddress}` : ""}
              </p>
            ) : null}
            {preview?.far ? (
              <label className="field">
                <span>Reason (required)</span>
                <textarea data-testid="far-reason" value={reason} onChange={(event) => setReason(event.target.value)} />
              </label>
            ) : null}
            <label className="field">
              <span>Note</span>
              <textarea value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            <p className="ck-note">Clock-ins, breaks and clock-outs request location.</p>
            {preview?.far ? <p className="flagline">You can still clock in. This entry will be flagged for {preview.managerName}.</p> : null}
            {error && <p className="banner error" role="alert">{error}</p>}
            <button type="button" className="sh-btn" data-testid="clock-in-confirm" disabled={pending || !preview} onClick={submitIn}>
              {preview?.far ? "Clock in anyway" : "Clock in"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
    <p className="ck-note">Clock-ins, breaks and clock-outs request location.</p>
    </div>
  );
}
