"use client";

import { usePathname } from "next/navigation";

function Icon({ d }: { d: string }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" width="22" height="22">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ICONS = {
  work: "M6 4h12v16H6zM9 8h6M9 12h6M9 16h4",
  projects: "M4 7h7v5H4zM13 7h7v5h-7zM4 14h7v5H4zM13 14h7v5h-7z",
  overview: "M4 16l5-5 3 3 7-8M4 20h16",
};

export function MainNav({
  showOverview,
  variant,
}: {
  showOverview: boolean;
  variant: "side" | "bottom";
}) {
  const path = usePathname();
  const items = [
    { href: "/", label: "My Work", icon: ICONS.work, test: "nav-my-work", current: path === "/" },
    {
      href: "/projects",
      label: "Projects",
      icon: ICONS.projects,
      test: "nav-projects",
      current: path.startsWith("/projects"),
    },
    ...(showOverview
      ? [
          {
            href: "/overview",
            label: "Overview",
            icon: ICONS.overview,
            test: "nav-overview",
            current: path.startsWith("/overview"),
          },
        ]
      : []),
  ];
  return (
    <nav className={variant === "side" ? "side-nav" : "bottom-nav"} aria-label="Main">
      {items.map((item) => (
        <a
          key={item.href}
          className={variant === "side" ? "side-link" : "nav-link"}
          href={item.href}
          data-testid={variant === "bottom" ? item.test : undefined}
          aria-current={item.current ? "page" : undefined}
        >
          <Icon d={item.icon} />
          {item.label}
        </a>
      ))}
    </nav>
  );
}
