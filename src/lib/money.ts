export function formatRM(cents: number) {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const ringgit = Math.floor(abs / 100);
  const sen = String(abs % 100).padStart(2, "0");
  const grouped = String(ringgit).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}RM ${grouped}.${sen}`;
}

export function parseRinggit(value: string) {
  const cleaned = value.trim().replace(/,/g, "").replace(/^RM\s*/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isFinite(cents) || cents <= 0) return null;
  return cents;
}
