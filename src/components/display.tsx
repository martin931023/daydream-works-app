import { formatDateTimeKL, formatDisplayDate, isOverdue, klToday } from "@/lib/dates";
import {
  FILE_CATEGORY_LABEL,
  PRIORITY_LABEL,
  PROJECT_STATE_LABEL,
  PROJECT_TYPE_LABEL,
  REVISION_STATE_LABEL,
  ROLE_LABEL,
  TASK_STATUS_LABEL,
  type FileCategory,
  type Priority,
  type ProjectState,
  type ProjectType,
  type Role,
} from "@/lib/labels";

export function labelRole(role: string) {
  return ROLE_LABEL[role as Role] ?? role;
}
export function labelType(type: string) {
  return PROJECT_TYPE_LABEL[type as ProjectType] ?? type;
}
export function labelState(state: string) {
  return PROJECT_STATE_LABEL[state as ProjectState] ?? state;
}
export function labelStatus(status: string) {
  return TASK_STATUS_LABEL[status as keyof typeof TASK_STATUS_LABEL] ?? status;
}
export function labelPriority(priority: string) {
  return PRIORITY_LABEL[priority as Priority] ?? priority;
}
export function labelCategory(category: string) {
  return FILE_CATEGORY_LABEL[category as FileCategory] ?? category;
}
export function labelRevision(state: string) {
  return REVISION_STATE_LABEL[state as keyof typeof REVISION_STATE_LABEL] ?? state;
}

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill pill-${status.toLowerCase()}`}>{labelStatus(status)}</span>;
}

function dueLabel(due: string, today: string) {
  const shown = formatDisplayDate(due);
  return due.slice(0, 4) === today.slice(0, 4) ? shown.replace(/ \d{4}$/, "") : shown;
}

export function Due({ due, status }: { due: string; status: string }) {
  const today = klToday();
  if (isOverdue(due, status, today)) {
    return <span className="due overdue">Overdue · {dueLabel(due, today)}</span>;
  }
  if (status !== "DONE" && due === today) return <span className="due">Due today</span>;
  return <span className="due">Due {dueLabel(due, today)}</span>;
}

export function When({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatDateTimeKL(new Date(iso))}</time>;
}

export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {body ? <p className="lede">{body}</p> : null}
      {action ? <div className="actions" style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  );
}

export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Keep hyphenated names on one line. The character looks the same as a hyphen. */
export function NameCode({ name, code }: { name: string; code?: string | null }) {
  const safe = name.replaceAll("-", "\u2011");
  return (
    <span className="name-code">
      <span className="name-text">{safe}</span>
      {code ? <span className="code-mark">{code}</span> : null}
    </span>
  );
}

const CLAIM_ACTION_LABEL: Record<string, string> = {
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PAID: "Paid",
  WITHDRAWN: "Withdrawn",
  EDITED: "Edited",
};

export function claimActionLabel(action: string) {
  return CLAIM_ACTION_LABEL[action] ?? action.charAt(0) + action.slice(1).toLowerCase();
}
