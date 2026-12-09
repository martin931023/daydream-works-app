export function Flower({ small = false, onCream = false }: { small?: boolean; onCream?: boolean }) {
  const size = small ? 22 : 38;
  const petal = onCream ? "#FC5810" : "#FFF6EB";
  return (
    <svg className="flower" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <ellipse cx="50" cy="27" rx="14" ry="23" transform="rotate(0 50 50)" fill={petal} />
      <ellipse cx="50" cy="27" rx="14" ry="23" transform="rotate(60 50 50)" fill={petal} />
      <ellipse cx="50" cy="27" rx="14" ry="23" transform="rotate(120 50 50)" fill={petal} />
      <ellipse cx="50" cy="27" rx="14" ry="23" transform="rotate(180 50 50)" fill={petal} />
      <ellipse cx="50" cy="27" rx="14" ry="23" transform="rotate(240 50 50)" fill={petal} />
      <ellipse cx="50" cy="27" rx="14" ry="23" transform="rotate(300 50 50)" fill={petal} />
      <circle cx="50" cy="50" r="12" fill="#3B1A0E" />
    </svg>
  );
}
