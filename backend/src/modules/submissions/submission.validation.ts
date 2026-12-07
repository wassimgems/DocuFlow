import { z } from "zod";

export const upsertSubmissionSchema = z.object({
  templateId: z.string().min(1),
  responses: z.record(z.unknown()).default({}),
});

export const updateResponsesSchema = z.object({
  responses: z.record(z.unknown()),
});

export const transitionStatusSchema = z.object({
  status: z.enum(["Under Review", "Action Required", "Approved", "Rejected"]),
  notes: z.string().max(2000).optional().default(""),
  internalNotes: z.string().max(2000).optional(),
});

export const commentSchema = z.object({
  message: z.string().min(1).max(2000),
  visibility: z.enum(["public", "internal"]).optional().default("public"),
});

export type UpsertSubmissionInput = z.infer<typeof upsertSubmissionSchema>;
export type UpdateResponsesInput = z.infer<typeof updateResponsesSchema>;
export type TransitionStatusInput = z.infer<typeof transitionStatusSchema>;
export type CommentInput = z.infer<typeof commentSchema>;
