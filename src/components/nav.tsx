"use client";

import { usePathname } from "next/navigation";

function Icon({ d }: { d: string }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ICONS = {
  work: "M3 6l1.5 1.5L8 4M3 13l1.5 1.5L8 11M3 20l1.5 1.5L8 18M12 6h9M12 13h9M12 20h9",
  projects: "M7 4h5l2 2h7v12H7zM3 8v13h14",
  schedule: "M4 5h16v15H4zM4 9h16M8 3v4M16 3v4",
  hours: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18",
  claims: "M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2zM9 8h6M9 12h6M9 16h4",
  overview: "M3 4h18v16H3zM3 10h18M10 10v10",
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
    { href: "/", label: variant === "bottom" ? "Work" : "My Work", icon: ICONS.work, test: "nav-my-work", current: path === "/" },
    {
      href: "/projects",
      label: "Projects",
      icon: ICONS.projects,
      test: "nav-projects",
      current: path.startsWith("/projects"),
    },
    {
      href: "/schedule",
      label: "Schedule",
      icon: ICONS.schedule,
      test: "nav-schedule",
      current: path.startsWith("/schedule"),
    },
    {
      href: "/hours",
      label: variant === "bottom" ? "Site" : "Site & hours",
      icon: ICONS.hours,
      test: "nav-hours",
      current: path.startsWith("/hours"),
    },
    {
      href: "/claims",
      label: "Claims",
      icon: ICONS.claims,
      test: "nav-claims",
      current: path.startsWith("/claims") || path.startsWith("/project-codes"),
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
