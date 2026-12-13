"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// A new server render acknowledges that the app has received fresh page data.
const TaskRender = createContext(0);

export function TaskRenderProvider({ renderedAt, children }: { renderedAt: number; children: React.ReactNode }) {
  return <TaskRender.Provider value={renderedAt}>{children}</TaskRender.Provider>;
}

function hasUnsavedInputs() {
  return Array.from(document.querySelectorAll("input, textarea, select")).some((field) => {
    if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) {
      return field.checked !== field.defaultChecked;
    }
    if (field instanceof HTMLSelectElement) {
      const defaultIndex = Array.from(field.options).findIndex((option) => option.defaultSelected);
      return field.selectedIndex !== Math.max(0, defaultIndex);
    }
    return (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
      field.value !== field.defaultValue;
  });
}

export function useTaskRefresh() {
  const router = useRouter();
  const renderedAt = useContext(TaskRender);
  const retry = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(retry.current), [renderedAt]);

  return () => {
    window.clearTimeout(retry.current);
    const page = window.location.href;
    router.refresh();
    // Retry the read once if the old view is still mounted. Never repeat the write.
    retry.current = window.setTimeout(() => {
      if (window.location.href !== page) return;
      if (hasUnsavedInputs() || document.activeElement?.matches("input, textarea, select")) {
        router.refresh();
      } else {
        window.location.reload();
      }
    }, 3000);
  };
}
