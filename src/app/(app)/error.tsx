"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="empty">
      <h2>Something went wrong</h2>
      <p className="lede">Refresh the page. If it keeps happening, tell a director.</p>
      <button className="btn btn-primary" type="button" onClick={() => reset()}>
        Try again
      </button>
    </div>
  );
}
