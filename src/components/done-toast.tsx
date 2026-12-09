"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Flower } from "./flower";
import { send } from "./api";

type Toast = { taskId: string; title: string };

export function DoneToast() {
  const router = useRouter();
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    const read = () => {
      const raw = sessionStorage.getItem("dw-done-toast");
      if (!raw) return;
      try {
        setToast(JSON.parse(raw) as Toast);
      } catch {
        sessionStorage.removeItem("dw-done-toast");
      }
    };
    read();
    window.addEventListener("dw-done-toast", read);
    return () => window.removeEventListener("dw-done-toast", read);
  }, []);

  if (!toast) return null;
  return (
    <div className="done-toast" role="status">
      <span className="done-flower"><Flower small /></span>
      <span>
        <b>Done</b>
        <span>{toast.title}</span>
      </span>
      <button
        type="button"
        className="toast-undo"
        onClick={async () => {
          await send(`/api/tasks/${toast.taskId}/undo`, { method: "POST", body: {} });
          sessionStorage.removeItem("dw-done-toast");
          setToast(null);
          router.refresh();
        }}
      >
        Undo
      </button>
    </div>
  );
}

export function rememberDone(taskId: string, title: string) {
  const payload = JSON.stringify({ taskId, title });
  sessionStorage.setItem("dw-done-toast", payload);
  window.dispatchEvent(new Event("dw-done-toast"));
}
