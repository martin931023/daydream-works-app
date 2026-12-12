"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CLAIM_CATEGORIES, CLAIM_CATEGORY_LABEL } from "@/lib/labels";
import { ApiError, send } from "./api";

type Code = { id: string; code: string; name: string; demo: boolean };

export function WithdrawButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-quiet"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await send(`/api/claims/${id}/withdraw`, { body: {} });
        router.refresh();
      }}
    >
      Withdraw
    </button>
  );
}

export function ReviewButtons({ id, status, director }: { id: string; status: string; director: boolean }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function run(url: string, body: unknown) {
    setError(null);
    try {
      await send(url, { body });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    }
  }
  const submitted = status === "SUBMITTED";
  const canPay = director && status === "APPROVED";
  return (
    <div className="decide">
      {error ? <p className="banner error">{error}</p> : null}
      {submitted || canPay ? (
        <div className="decide-primary">
          {submitted ? <button type="button" className="btn btn-primary" onClick={() => run(`/api/claims/${id}/decide`, { decision: "approve" })}>Approve</button> : null}
          {canPay ? <button type="button" className="btn btn-primary" onClick={() => run(`/api/claims/${id}/pay`, {})}>Mark paid</button> : null}
        </div>
      ) : null}
      {submitted ? (
        <div className="decide-reject">
          <label className="field">
            <span>Reason</span>
            <input value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Reason" />
          </label>
          <button type="button" className="btn btn-secondary" onClick={() => run(`/api/claims/${id}/decide`, { decision: "reject", reason })}>Reject</button>
        </div>
      ) : null}
    </div>
  );
}

export function ClaimForm({ codes }: { codes: Code[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [projectId, setProjectId] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [receiptName, setReceiptName] = useState("");
  const chosen = codes.find((item) => item.id === projectId);
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return codes
      .filter((item) => !needle || `${item.code} ${item.name}`.toLowerCase().includes(needle))
      .slice(0, 12);
  }, [codes, query]);

  return (
    <form
      className="panel"
      data-testid="claim-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        if (!projectId) {
          setError("Choose a project code.");
          return;
        }
        setPending(true);
        const form = new FormData(event.currentTarget);
        form.set("projectId", projectId);
        try {
          await send("/api/claims", { body: form });
          router.refresh();
          event.currentTarget.reset();
          setProjectId("");
          setQuery("");
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h2>New claim</h2>
      {error ? <p className="banner error" role="alert">{error}</p> : null}
      <label className="field">
        <span>Project code</span>
        <input
          aria-label="Project code"
          value={chosen ? `${chosen.code} · ${chosen.name}` : query}
          placeholder="Search code or name"
          onChange={(event) => {
            setQuery(event.target.value);
            setProjectId("");
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          autoComplete="off"
        />
      </label>
      {open ? (
        <div className="code-list" role="listbox">
          {matches.length === 0 ? <p className="muted">No matching code.</p> : matches.map((item) => (
            <button
              key={item.id}
              type="button"
              className="code-option"
              onClick={() => {
                setProjectId(item.id);
                setQuery("");
                setOpen(false);
              }}
            >
              <span className="code-mark">{item.code}</span>
              {item.name}
            </button>
          ))}
        </div>
      ) : null}
      <label className="field">
        <span>Date (DD/MM/YYYY)</span>
        <input name="spentOn" type="date" required suppressHydrationWarning />
      </label>
      <label className="field">
        <span>Category</span>
        <select name="category" defaultValue="TRANSPORT" required>
          {CLAIM_CATEGORIES.map((category) => (
            <option key={category} value={category}>{CLAIM_CATEGORY_LABEL[category]}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Amount (RM)</span>
        <input name="amount" inputMode="decimal" placeholder="0.00" required />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea name="description" />
      </label>
      <div className="field">
        <span id="receipt-label">Receipt</span>
        <div className="file-row">
          <label className="btn btn-secondary file-pick">
            Upload receipt
            <input
              name="receipt"
              type="file"
              accept="image/*,application/pdf"
              aria-labelledby="receipt-label"
              onChange={(event) => setReceiptName(event.target.files?.[0]?.name ?? "")}
            />
          </label>
          <span className="file-name">{receiptName || "No file chosen"}</span>
        </div>
      </div>
      <p className="muted">A receipt is required except for parking and toll.</p>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Sending…" : "Submit claim"}</button>
    </form>
  );
}
