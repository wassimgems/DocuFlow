import { z } from "zod";

export const clauseInputSchema = z.object({
  clauseKey: z.string(),
  title: z.string().min(1),
  originalText: z.string().min(1),
  plainSummary: z.string().min(1),
  category: z
    .enum([
      "payment",
      "confidentiality",
      "deliverables",
      "termination",
      "liability",
      "general",
    ])
    .default("general"),
  isKeyObligation: z.boolean().default(true),
});

export const fieldInputSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z
    .enum(["text", "textarea", "email", "number", "date", "checkbox", "select"])
    .default("text"),
  required: z.boolean().default(true),
  placeholder: z.string().optional().default(""),
  helperText: z.string().optional().default(""),
  options: z.array(z.string()).optional().default([]),
  conditionalOn: z
    .object({
      fieldKey: z.string(),
      equals: z.union([z.string(), z.number(), z.boolean()]),
    })
    .nullable()
    .optional()
    .default(null),
});

export const summaryCardInputSchema = z.object({
  cardId: z.string(),
  title: z.string(),
  summary: z.string(),
  cardType: z.enum(["key_term", "obligation", "requirement", "info"]),
  highlights: z.array(z.string()).default([]),
});

export const templateCreateSchema = z.object({
  title: z.string().min(2).max(160),
  category: z.string().min(2).max(80).default("Agreement"),
  description: z.string().min(4),
  purpose: z.string().optional().default(""),
  draftText: z.string().optional().default(""),
  clauses: z.array(clauseInputSchema).default([]),
  fields: z.array(fieldInputSchema).default([]),
  summaryCards: z.array(summaryCardInputSchema).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  status: z.enum(["Draft", "Active", "Archived"]).optional().default("Draft"),
});

export const templateUpdateSchema = templateCreateSchema.partial();

export type TemplateCreateInput = z.infer<typeof templateCreateSchema>;
export type TemplateUpdateInput = z.infer<typeof templateUpdateSchema>;
