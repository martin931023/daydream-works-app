export const PROJECT_COLOURS = [
  { id: "terra", label: "Terracotta", hex: "#EBA98C" },
  { id: "apricot", label: "Apricot", hex: "#FFC47E" },
  { id: "sand", label: "Sand", hex: "#E6D2AB" },
  { id: "peach", label: "Peach", hex: "#FFD6C2" },
  { id: "blush", label: "Blush", hex: "#F3C7B8" },
  { id: "clay", label: "Clay", hex: "#F6C9A0" },
] as const;

export type ProjectColourId = (typeof PROJECT_COLOURS)[number]["id"];

const COLOUR_IDS = PROJECT_COLOURS.map((item) => item.id);

export function isProjectColour(value: string): value is ProjectColourId {
  return COLOUR_IDS.includes(value as ProjectColourId);
}

export function colourHex(id: string | null | undefined) {
  return PROJECT_COLOURS.find((item) => item.id === id)?.hex ?? PROJECT_COLOURS[0].hex;
}

export function nextProjectColour(existingCount: number): ProjectColourId {
  return PROJECT_COLOURS[Math.abs(existingCount) % PROJECT_COLOURS.length].id;
}

const SKIP = new Set(["the", "a", "an", "of", "and", "for", "at"]);

export function projectInitials(name: string) {
  const words = name
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !SKIP.has(word.toLowerCase()));
  const first = words[0] ?? "P";
  const second = words[1] ?? first.slice(1) ?? "X";
  return `${first[0] ?? "P"}${second[0] ?? "X"}`.toUpperCase();
}
