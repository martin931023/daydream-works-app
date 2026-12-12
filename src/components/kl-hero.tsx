/** Date and greeting are computed by the server page and only printed here. */
export function KlHero({ date, greeting }: { date: string; greeting: string }) {
  return (
    <>
      <p className="eyebrow">{date}</p>
      <h1>{greeting}</h1>
    </>
  );
}
