"use client";

/** Date and greeting are computed on the server in Asia/Kuala_Lumpur and only displayed here. */
export function KlHero({ date, greeting }: { date: string; greeting: string }) {
  return (
    <>
      <p className="eyebrow">{date}</p>
      <h1>{greeting}</h1>
    </>
  );
}
