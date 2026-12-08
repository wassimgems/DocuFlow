import { z } from "zod";
import {
  ISummaryCard,
  ITemplateClause,
  ITemplateField,
} from "../../modules/templates/template.model";
import { IValidationResult } from "../../modules/submissions/submission.model";
import { validateResponsesDeterministic } from "./validationService";

const LEGAL_DISCLAIMER =
  "This plain-language summary is provided to aid understanding and does not constitute formal legal advice or certified legal interpretation.";

const clauseSchema = z.object({
  clauseKey: z.string(),
  title: z.string(),
  originalText: z.string(),
  plainSummary: z.string(),
  category: z.enum([
    "payment",
    "confidentiality",
    "deliverables",
    "termination",
    "liability",
    "general",
  ]),
  isKeyObligation: z.boolean(),
});

const fieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(["text", "textarea", "email", "number", "date", "checkbox", "select"]),
  required: z.boolean(),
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

const extractResponseSchema = z.object({
  source: z.enum(["llm", "heuristic"]),
  clauses: z.array(clauseSchema),
  suggestedFields: z.array(fieldSchema),
  warnings: z.array(z.string()).default([]),
});

const summaryCardSchema = z.object({
  cardId: z.string(),
  title: z.string(),
  summary: z.string(),
  cardType: z.enum(["key_term", "obligation", "requirement", "info"]),
  highlights: z.array(z.string()).default([]),
});

const summarizeResponseSchema = z.object({
  source: z.enum(["llm", "heuristic"]),
  disclaimer: z.string(),
  cards: z.array(summaryCardSchema),
});

const issueSchema = z.object({
  key: z.string(),
  label: z.string(),
  reason: z.string(),
  prompt: z.string(),
});

const validateResponseSchema = z.object({
  source: z.enum(["llm", "heuristic"]),
  isComplete: z.boolean(),
  completenessScore: z.number().min(0).max(100),
  missingFields: z.array(issueSchema),
  formatErrors: z.array(issueSchema),
  claritySuggestions: z.array(z.string()).default([]),
});

const getAiBaseUrl = (): string => {
  return (process.env.AI_SERVICE_URL || "http://localhost:5001")
    .trim()
    .replace(/\/$/, "");
};

async function postJsonWithTimeout<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  timeoutMs = 8000
): Promise<T | null> {
  if (process.env.NODE_ENV === "test" && process.env.ENABLE_AI_IN_TESTS !== "true") {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${getAiBaseUrl()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const parsed = schema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fallback deterministic extractor when Flask AI service is unavailable.
 */
function fallbackExtract(draftText: string): {
  source: "backend-fallback";
  clauses: ITemplateClause[];
  suggestedFields: ITemplateField[];
  warnings: string[];
} {
  const paragraphs = draftText
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const clauses: ITemplateClause[] = paragraphs.slice(0, 10).map((text, idx) => ({
    clauseKey: `clause_${idx + 1}`,
    title: `Section ${idx + 1}`,
    originalText: text.slice(0, 1000),
    plainSummary: `Key point: ${text.split(/[.!?]/)[0]?.trim() || text.slice(0, 160)}`,
    category: "general",
    isKeyObligation: /\b(must|shall|required|agree|confirm)\b/i.test(text),
  }));

  const suggestedFields: ITemplateField[] = [];
  const lowered = draftText.toLowerCase();
  const candidates: Array<[RegExp, ITemplateField]> = [
    [
      /\b(full\s+name|name|contractor|applicant)\b/i,
      {
        key: "full_name",
        label: "Full Name",
        type: "text",
        required: true,
        placeholder: "Enter full name",
        helperText: "Legal name of the signer or applicant.",
      },
    ],
    [
      /\bemail\b/i,
      {
        key: "email",
        label: "Email Address",
        type: "email",
        required: true,
        placeholder: "name@example.com",
        helperText: "Email for status notifications.",
      },
    ],
    [
      /\b(start\s+date|effective\s+date)\b/i,
      {
        key: "start_date",
        label: "Start Date",
        type: "date",
        required: true,
        placeholder: "YYYY-MM-DD",
        helperText: "Expected start date.",
      },
    ],
    [
      /\b(scope|deliverable|services)\b/i,
      {
        key: "project_scope",
        label: "Project Scope & Deliverables",
        type: "textarea",
        required: true,
        placeholder: "Describe deliverables...",
        helperText: "Outline key deliverables and milestones.",
      },
    ],
  ];

  for (const [regex, field] of candidates) {
    if (regex.test(lowered)) {
      suggestedFields.push(field);
    }
  }

  if (/\b(agree|terms|acknowledge|consent)\b/i.test(lowered)) {
    suggestedFields.push({
      key: "terms_acknowledged",
      label: "I acknowledge and agree to the stated terms",
      type: "checkbox",
      required: true,
      helperText: "Mandatory acknowledgement before submitting.",
    });
  }

  return {
    source: "backend-fallback",
    clauses,
    suggestedFields,
    warnings: [
      "AI service unavailable; generated basic fallback clauses and fields. Please review and refine manually.",
    ],
  };
}

export function buildFallbackSummaryCards(
  title: string,
  description: string,
  clauses: ITemplateClause[],
  fields: ITemplateField[]
): { source: "backend-fallback"; disclaimer: string; cards: ISummaryCard[] } {
  const cards: ISummaryCard[] = [
    {
      cardId: "card_overview",
      title: "What This Document Covers",
      summary: description || `${title} collects required intake responses and confirmations.`,
      cardType: "info",
      highlights: [`${fields.length} total fields`],
    },
  ];

  clauses.slice(0, 5).forEach((c, idx) => {
    cards.push({
      cardId: `card_clause_${idx + 1}`,
      title: c.title,
      summary: c.plainSummary || c.originalText.slice(0, 220),
      cardType: c.isKeyObligation ? "obligation" : "key_term",
      highlights: [`Category: ${c.category}`],
    });
  });

  const requiredLabels = fields.filter((f) => f.required).map((f) => f.label);
  if (requiredLabels.length > 0) {
    cards.push({
      cardId: "card_required",
      title: "Required Information",
      summary: "All required fields must be completed before you can submit.",
      cardType: "requirement",
      highlights: requiredLabels.slice(0, 8),
    });
  }

  return {
    source: "backend-fallback",
    disclaimer: LEGAL_DISCLAIMER,
    cards,
  };
}

export const extractDraftWithAI = async (payload: {
  draftText: string;
  title?: string;
  category?: string;
}) => {
  const aiResult = await postJsonWithTimeout(
    "/extract",
    payload,
    extractResponseSchema,
    10000
  );
  if (aiResult) {
    return aiResult;
  }
  return fallbackExtract(payload.draftText);
};

export const summarizeTemplateWithAI = async (payload: {
  title: string;
  description: string;
  category?: string;
  clauses: ITemplateClause[];
  fields: ITemplateField[];
}) => {
  const aiResult = await postJsonWithTimeout(
    "/summarize",
    payload,
    summarizeResponseSchema,
    8000
  );
  if (aiResult) {
    return aiResult;
  }
  return buildFallbackSummaryCards(
    payload.title,
    payload.description,
    payload.clauses,
    payload.fields
  );
};

export const validateSubmissionWithAI = async (
  fields: ITemplateField[],
  responses: Record<string, unknown>,
  clauses: ITemplateClause[] = []
): Promise<IValidationResult> => {
  // Backend deterministic check is always run as source of truth
  const deterministic = validateResponsesDeterministic(fields, responses);

  const aiResult = await postJsonWithTimeout(
    "/validate",
    { fields, responses, clauses },
    validateResponseSchema,
    6000
  );

  if (!aiResult) {
    return deterministic;
  }

  // Never allow AI response to override backend required/format failures
  const aiSuggestions = aiResult.claritySuggestions ?? [];
  if (!deterministic.isComplete) {
    return {
      ...deterministic,
      claritySuggestions: aiSuggestions,
      source: aiResult.source,
    };
  }

  return {
    isComplete: deterministic.isComplete && aiResult.isComplete,
    completenessScore: Math.min(deterministic.completenessScore, aiResult.completenessScore),
    missingFields: deterministic.missingFields,
    formatErrors: deterministic.formatErrors,
    claritySuggestions:
      aiSuggestions.length > 0 ? aiSuggestions : deterministic.claritySuggestions,
    source: aiResult.source,
    checkedAt: new Date(),
  };
};
