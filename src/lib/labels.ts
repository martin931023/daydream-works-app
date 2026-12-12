export const CLAIM_CATEGORIES = [
  "TRANSPORT",
  "PARKING_TOLL",
  "MATERIALS",
  "MEALS",
  "ACCOMMODATION",
  "OTHER",
] as const;
export type ClaimCategory = (typeof CLAIM_CATEGORIES)[number];

export const CLAIM_CATEGORY_LABEL: Record<ClaimCategory, string> = {
  TRANSPORT: "Transport",
  PARKING_TOLL: "Parking & toll",
  MATERIALS: "Materials",
  MEALS: "Meals",
  ACCOMMODATION: "Accommodation",
  OTHER: "Other",
};

export const CLAIM_STATUSES = ["SUBMITTED", "APPROVED", "REJECTED", "PAID", "WITHDRAWN"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_STATUS_LABEL: Record<ClaimStatus, string> = {
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PAID: "Paid",
  WITHDRAWN: "Withdrawn",
};

export const PROJECT_CODE_PATTERN = /^\d{2}-[A-Z0-9]{2,4}-\d{3}$/;

export function normaliseProjectCode(value: string) {
  return value.trim().toUpperCase();
}

export const LEAVE_TYPES = ["ANNUAL", "MEDICAL", "OTHER"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  ANNUAL: "Annual leave",
  MEDICAL: "Medical leave",
  OTHER: "Other",
};

export const ROLES = ["ADMIN", "PROJECT_MANAGER", "TEAM_MEMBER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Director",
  PROJECT_MANAGER: "Project manager",
  TEAM_MEMBER: "Team member",
};

export const PROJECT_TYPES = [
  "RETAIL_INTERIOR",
  "POPUP_KIOSK",
  "VISUAL_MERCHANDISING",
  "RENOVATION",
  "EVENT_ACTIVATION",
  "OTHER",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  RETAIL_INTERIOR: "Retail interior",
  POPUP_KIOSK: "Pop-up / kiosk",
  VISUAL_MERCHANDISING: "Visual merchandising",
  RENOVATION: "Renovation",
  EVENT_ACTIVATION: "Event / activation",
  OTHER: "Other",
};

export const PROJECT_STATES = ["ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"] as const;
export type ProjectState = (typeof PROJECT_STATES)[number];

export const PROJECT_STATE_LABEL: Record<ProjectState, string> = {
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};

export const TASK_STATUSES = ["TODO", "DOING", "NEEDS_REVIEW", "DONE"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  DOING: "Doing",
  NEEDS_REVIEW: "Needs review",
  DONE: "Done",
};

export const PRIORITIES = ["LOW", "NORMAL", "HIGH"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
};

export const FILE_CATEGORIES = [
  "REFERENCES",
  "DRAWINGS_ARTWORK",
  "PRODUCTION_FILES",
  "SITE_PHOTOS",
] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number];

export const FILE_CATEGORY_LABEL: Record<FileCategory, string> = {
  REFERENCES: "References",
  DRAWINGS_ARTWORK: "Drawings & Artwork",
  PRODUCTION_FILES: "Production Files",
  SITE_PHOTOS: "Site Photos",
};

export const REVISION_STATE_LABEL = {
  WORKING: "Working file",
  APPROVED: "Approved for Production",
  SUPERSEDED: "Superseded",
} as const;

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}
