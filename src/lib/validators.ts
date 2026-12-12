import { z } from "zod";
import { inclusiveDays, isValidDateOnly } from "./dates";
import { PROJECT_COLOURS } from "./colour";
import { CLAIM_CATEGORIES, CLAIM_STATUSES, FILE_CATEGORIES, LEAVE_TYPES, PRIORITIES, PROJECT_CODE_PATTERN, PROJECT_STATES, PROJECT_TYPES, ROLES, TASK_STATUSES, normaliseProjectCode } from "./labels";

const dateOnly = z
  .string()
  .refine(isValidDateOnly, "Enter a real date.");

const optionalDate = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim() ?? "";
    return trimmed.length ? trimmed : undefined;
  })
  .refine((value) => value === undefined || isValidDateOnly(value), "Enter a real date.");

const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed.length ? trimmed : undefined;
    });

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email.").transform((value) => value.toLowerCase()),
  password: z.string().min(1, "Enter your password."),
});

export const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email.").transform((value) => value.toLowerCase()),
  name: z.string().trim().min(1, "Enter their name.").max(80, "Name is too long."),
  role: z.enum(ROLES, { message: "Choose a role." }),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(20, "This invite link is not valid."),
  password: z.string().min(10, "Use at least 10 characters."),
});

export const profileSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name.").max(80).optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    const next = value.newPassword?.trim() ?? "";
    const current = value.currentPassword ?? "";
    if (!next && !value.name) {
      ctx.addIssue({ code: "custom", message: "Nothing to update.", path: ["name"] });
    }
    if (next && next.length < 10) {
      ctx.addIssue({
        code: "custom",
        message: "Use at least 10 characters.",
        path: ["newPassword"],
      });
    }
    if (next && !current) {
      ctx.addIssue({
        code: "custom",
        message: "Enter your current password.",
        path: ["currentPassword"],
      });
    }
  });

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Enter a project name.").max(140, "Project name is too long."),
  projectManagerId: z.string().min(1, "Choose a project manager."),
  code: optionalText(40),
  clientName: optionalText(140),
  siteAddress: optionalText(300),
  type: z.enum(PROJECT_TYPES).optional(),
  brief: optionalText(5000),
  targetCompletionDate: optionalDate,
  teamMemberIds: z.array(z.string()).optional(),
});

const clearableText = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => {
      if (value === undefined || value === null) return undefined;
      const trimmed = value.trim();
      return trimmed.length ? trimmed : null;
    });

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1, "Enter a project name.").max(140).optional(),
  projectManagerId: z.string().min(1).optional(),
  code: clearableText(40),
  clientName: clearableText(140),
  siteAddress: clearableText(300),
  type: z.enum(PROJECT_TYPES).optional(),
  brief: clearableText(5000),
  targetCompletionDate: z
    .string()
    .nullish()
    .transform((value) => {
      if (value === undefined || value === null) return undefined;
      const trimmed = value.trim();
      return trimmed.length ? trimmed : null;
    })
    .refine((value) => value === undefined || value === null || isValidDateOnly(value), "Enter a real date."),
  state: z.enum(PROJECT_STATES).optional(),
  colour: z.enum(PROJECT_COLOURS.map((item) => item.id) as [string, ...string[]]).optional(),
  siteLatitude: z.number().min(-90).max(90).nullable().optional(),
  siteLongitude: z.number().min(-180).max(180).nullable().optional(),
  siteRadiusM: z.number().int().min(50).max(5000).optional(),
});

export const memberSchema = z.object({
  userId: z.string().min(1, "Choose a person."),
});

export const milestoneSchema = z.object({
  title: z.string().trim().min(1, "Enter a milestone name.").max(120),
  date: dateOnly,
});

export const createTaskSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(1, "Enter a task title.").max(160, "Title is too long."),
  ownerId: z.string().min(1, "Choose one accountable owner."),
  dueDate: dateOnly,
  description: optionalText(5000),
  checklist: z.array(z.string().trim().min(1).max(200)).max(30).optional(),
  priority: z.enum(PRIORITIES).optional(),
  reviewRequired: z.boolean().optional(),
  reviewerId: z
    .preprocess((value) => (typeof value === "string" && value.trim() === "" ? undefined : value), z.string().optional()),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, "Enter a task title.").max(160).optional(),
  description: optionalText(5000),
  ownerId: z.string().min(1).optional(),
  dueDate: dateOnly.optional(),
  priority: z.enum(PRIORITIES).optional(),
  reviewRequired: z.boolean().optional(),
  reviewerId: z.string().nullable().optional(),
  newChecklistItem: z.string().trim().min(1).max(200).optional(),
});

export const checklistSchema = z.object({
  done: z.boolean(),
});

export const submitSchema = z.object({
  note: optionalText(2000),
});

export const blockSchema = z.object({
  reason: z.string().trim().min(3, "Say what is stopping you.").max(1000),
  helpFrom: optionalText(200),
});

export const resolveBlockerSchema = z.object({
  note: optionalText(1000),
});

export const reviewSchema = z
  .object({
    decision: z.enum(["approve", "changes"]),
    comment: optionalText(2000),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "changes" && !value.comment) {
      ctx.addIssue({
        code: "custom",
        message: "Add a comment so they know what to change.",
        path: ["comment"],
      });
    }
  });

export const progressFieldsSchema = z.object({
  note: z.string().optional(),
  status: z.enum(["", ...TASK_STATUSES]).optional(),
});

function emptyToUndefined(value: unknown) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

export const taskQuerySchema = z.object({
  projectId: z.preprocess(emptyToUndefined, z.string().optional()),
  ownerId: z.preprocess(emptyToUndefined, z.string().optional()),
  status: z.preprocess(emptyToUndefined, z.enum(TASK_STATUSES).optional()),
  overdue: z.preprocess(emptyToUndefined, z.enum(["1", "0"]).optional()),
  blocked: z.preprocess(emptyToUndefined, z.enum(["1", "0"]).optional()),
  q: z.preprocess(emptyToUndefined, z.string().optional()),
  mine: z.preprocess(emptyToUndefined, z.enum(["1"]).optional()),
});

export const newDocumentFieldsSchema = z.object({
  category: z.enum(FILE_CATEGORIES, { message: "Choose a file category." }),
  title: z.string().optional(),
  note: z.string().optional(),
  taskId: z.string().optional(),
});

export const revisionFieldsSchema = z.object({
  note: z.string().optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters."),
});

const leaveFields = {
  startDate: dateOnly,
  endDate: dateOnly,
  type: z.enum(LEAVE_TYPES, { message: "Choose a leave type." }),
  halfDay: z.boolean().optional(),
  note: optionalText(500),
  userId: z.string().optional(),
};

function refineLeave(
  value: { startDate: string; endDate: string; halfDay?: boolean },
  ctx: z.RefinementCtx,
) {
  if (value.endDate < value.startDate) {
    ctx.addIssue({
      code: "custom",
      message: "The end date must be on or after the start date.",
      path: ["endDate"],
    });
    return;
  }
  if (inclusiveDays(value.startDate, value.endDate) > 60) {
    ctx.addIssue({
      code: "custom",
      message: "Leave can cover at most 60 days.",
      path: ["endDate"],
    });
  }
  if (value.halfDay && value.startDate !== value.endDate) {
    ctx.addIssue({
      code: "custom",
      message: "A half day only applies to a single day.",
      path: ["halfDay"],
    });
  }
}

export const createLeaveSchema = z.object(leaveFields).superRefine(refineLeave);

export const updateLeaveSchema = z
  .object({
    startDate: dateOnly,
    endDate: dateOnly,
    type: z.enum(LEAVE_TYPES, { message: "Choose a leave type." }),
    halfDay: z.boolean().optional(),
    note: optionalText(500),
  })
  .superRefine(refineLeave);

export const scheduleQuerySchema = z.object({
  view: z.preprocess(emptyToUndefined, z.enum(["week", "fortnight", "month"]).optional()),
  anchor: z.preprocess(emptyToUndefined, z.string().optional()),
  day: z.preprocess(emptyToUndefined, z.string().optional()),
  projectId: z.preprocess(emptyToUndefined, z.string().optional()),
  role: z.preprocess(emptyToUndefined, z.enum(ROLES).optional()),
  mine: z.preprocess(emptyToUndefined, z.enum(["1"]).optional()),
});

const optionalCoord = z.number().min(-180).max(180).nullable().optional();

export const clockPointSchema = z.object({
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: optionalCoord,
  locationUnavailable: z.boolean().optional(),
});

export const clockInSchema = clockPointSchema.extend({
  projectId: z.string().min(1, "Choose a project."),
  farReason: optionalText(500),
  note: optionalText(500),
});

export const clockPreviewSchema = clockPointSchema.extend({
  projectId: z.string().min(1, "Choose a project."),
});

export const correctClockSchema = z.object({
  clockInAt: z.string().optional(),
  clockOutAt: z.string().nullable().optional(),
  reason: z.string().trim().min(1, "A reason is required.").max(500),
});

export const hoursQuerySchema = z.object({
  view: z.preprocess(emptyToUndefined, z.enum(["week", "month"]).optional()),
  anchor: z.preprocess(emptyToUndefined, z.string().optional()),
  personId: z.preprocess(emptyToUndefined, z.string().optional()),
  projectId: z.preprocess(emptyToUndefined, z.string().optional()),
});

export const projectCodeBody = z.object({
  code: z.string().trim().min(1, "Enter a project code.").transform(normaliseProjectCode).refine((value) => PROJECT_CODE_PATTERN.test(value), "Use a code like 26-CC-001."),
  name: z.string().trim().min(1, "Enter a project name.").max(140),
});

export const projectCodeUpdate = z.object({
  code: z.string().trim().min(1).transform(normaliseProjectCode).optional(),
  name: z.string().trim().min(1).max(140).optional(),
  active: z.boolean().optional(),
});

export const claimFieldsSchema = z.object({
  projectId: z.string().min(1, "Choose a project code."),
  spentOn: dateOnly,
  category: z.enum(CLAIM_CATEGORIES, { message: "Choose a category." }),
  amount: z.string().trim().min(1, "Enter an amount."),
  description: optionalText(2000),
});

export const claimQuerySchema = z.object({
  projectId: z.preprocess(emptyToUndefined, z.string().optional()),
  status: z.preprocess(emptyToUndefined, z.enum(CLAIM_STATUSES).optional()),
  personId: z.preprocess(emptyToUndefined, z.string().optional()),
  month: z.preprocess(emptyToUndefined, z.string().regex(/^\d{4}-\d{2}$/).optional()),
});

export const claimDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500).optional(),
});

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length ? trimmed : null;
}
