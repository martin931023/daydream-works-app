"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, send } from "./api";
import { formatDistance } from "@/lib/geo";

type ProjectOption = {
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
  const [projectId, setProjectId] = useState(suggestion?.id ?? projects[0]?.id ?? "");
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
    try {
      const result = await send("/api/clock/preview", { body: { projectId, ...here } });
      setPreview({
        far: Boolean(result.far),
        distanceM: typeof result.distanceM === "number" ? result.distanceM : null,
        noLocation: Boolean(result.noLocation),
        managerName: String(result.managerName ?? "your project manager"),
        siteAddress: typeof result.siteAddress === "string" ? result.siteAddress : null,
      });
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
    <section className="clock-card" data-testid="clock-card">
      {error ? <p className="banner error" role="alert">{error}</p> : null}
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
            <span className="ck-k">Today on site</span>
            {suggestion ? <span className="mini">From today’s task</span> : null}
          </div>
          <h2>{suggestion ? suggestion.taskTitle : "Clock in"}</h2>
          {suggestion ? (
            <p className="where">
              <span className="pchip" style={{ background: suggestion.colour }}>{suggestion.initials}</span>
              {suggestion.name}
            </p>
          ) : (
            <label className="field">
              <span>Project</span>
              <select aria-label="Project" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          )}
          {(suggestion?.siteAddress ?? project?.siteAddress) ? <p className="site">{suggestion?.siteAddress ?? project?.siteAddress}</p> : null}
          <button type="button" className="ck-btn" data-testid="clock-in" disabled={pending || !projectId} onClick={openSheet}>Clock in</button>
          <p className="ck-note">Your location is saved only when you clock in or out.</p>
        </>
      )}
      {sheet ? (
        <div className="sheet-wrap" role="dialog" aria-label="Clock in">
          <button type="button" className="scrim" aria-label="Close" onClick={() => setSheet(false)} />
          <div className="sheet">
            <div className="sh-head">
              <h2>Clock in</h2>
              <button type="button" className="sh-x" onClick={() => setSheet(false)} aria-label="Close">×</button>
            </div>
            <label className="field">
              <span>Project</span>
              <select aria-label="Project" value={projectId} onChange={async (event) => {
                const id = event.target.value;
                setProjectId(id);
                const result = await send("/api/clock/preview", { body: { projectId: id, ...point } });
                setPreview({
                  far: Boolean(result.far),
                  distanceM: typeof result.distanceM === "number" ? result.distanceM : null,
                  noLocation: Boolean(result.noLocation),
                  managerName: String(result.managerName ?? "your project manager"),
                  siteAddress: typeof result.siteAddress === "string" ? result.siteAddress : null,
                });
              }}>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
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
            <p className="ck-note">Your location is saved only when you clock in or out.</p>
            {preview?.far ? <p className="flagline">You can still clock in. This entry will be flagged for {preview.managerName}.</p> : null}
            <button type="button" className="sh-btn" data-testid="clock-in-confirm" disabled={pending} onClick={submitIn}>
              {preview?.far ? "Clock in anyway" : "Clock in"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
