import { Response, Router } from "express";
import multer from "multer";
import { z } from "zod";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { Template } from "../models/Template";
import {
  extractDraftWithAI,
  summarizeTemplateWithAI,
} from "../services/aiClient";
import {
  notifyAllActiveSigners,
  recordAuditLog,
} from "../services/workflowService";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

const clauseInputSchema = z.object({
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

const fieldInputSchema = z.object({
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

const summaryCardInputSchema = z.object({
  cardId: z.string(),
  title: z.string(),
  summary: z.string(),
  cardType: z.enum(["key_term", "obligation", "requirement", "info"]),
  highlights: z.array(z.string()).default([]),
});

const templateCreateSchema = z.object({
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

// List templates (Signers only see Active templates)
router.get("/", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "signer") {
      filter.status = "Active";
    } else if (req.query.status && typeof req.query.status === "string") {
      filter.status = req.query.status;
    }

    if (req.query.category && typeof req.query.category === "string") {
      filter.category = req.query.category;
    }

    const templates = await Template.find(filter).sort({ updatedAt: -1 });
    res.status(200).json({ templates });
  } catch (err) {
    next(err);
  }
});

// Extract clauses & candidate fields from pasted draft text or uploaded file
router.post(
  "/extract",
  authenticate,
  authorize("admin", "reviewer"),
  upload.single("draftFile"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      let draftText = typeof req.body.draftText === "string" ? req.body.draftText : "";
      if (req.file && req.file.buffer) {
        draftText = req.file.buffer.toString("utf-8");
      }

      if (!draftText || draftText.trim().length < 10) {
        res.status(400).json({
          error: "Please provide at least 10 characters of draft text or upload a text/markdown draft file.",
        });
        return;
      }

      const extraction = await extractDraftWithAI({
        draftText,
        title: typeof req.body.title === "string" ? req.body.title : undefined,
        category: typeof req.body.category === "string" ? req.body.category : undefined,
      });

      res.status(200).json(extraction);
    } catch (err) {
      next(err);
    }
  }
);

// Get single template
router.get("/:id", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const template = await Template.findById(req.params.id);
    if (!template) {
      res.status(404).json({ error: "Template not found" });
      return;
    }

    if (req.user!.role === "signer" && template.status !== "Active") {
      res.status(403).json({ error: "Signers can only access active templates" });
      return;
    }

    res.status(200).json({ template });
  } catch (err) {
    next(err);
  }
});

// Admin: create template (defaults to Draft unless explicitly set Active)
router.post(
  "/",
  authenticate,
  authorize("admin"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const data = templateCreateSchema.parse(req.body);

      let summaryCards = data.summaryCards;
      let summaryDisclaimer =
        "This plain-language summary is provided to aid understanding and does not constitute formal legal advice.";

      if (!summaryCards || summaryCards.length === 0) {
        const summarized = await summarizeTemplateWithAI({
          title: data.title,
          description: data.description,
          category: data.category,
          clauses: data.clauses,
          fields: data.fields,
        });
        summaryCards = summarized.cards;
        summaryDisclaimer = summarized.disclaimer;
      }

      const template = await Template.create({
        ...data,
        summaryCards,
        summaryDisclaimer,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        createdBy: req.user!.id,
      });

      await recordAuditLog({
        templateId: template._id,
        action: "TEMPLATE_CREATED",
        newStatus: template.status,
        performedBy: req.user!.id,
        performedByName: req.user!.name,
        performedByRole: req.user!.role,
        notes: `Created template "${template.title}"`,
      });

      if (template.status === "Active") {
        await notifyAllActiveSigners({
          type: "TEMPLATE_ASSIGNED",
          title: `New Agreement / Form Available: ${template.title}`,
          message: `A new ${template.category} form is ready for completion.`,
          relatedTemplateId: template._id,
        });
      }

      res.status(201).json({ template });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: update template fields, clauses, summary cards, or metadata
router.put(
  "/:id",
  authenticate,
  authorize("admin"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const data = templateCreateSchema.partial().parse(req.body);
      const existing = await Template.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: "Template not found" });
        return;
      }

      const previousStatus = existing.status;
      Object.assign(existing, {
        ...data,
        dueDate:
          data.dueDate !== undefined
            ? data.dueDate
              ? new Date(data.dueDate)
              : null
            : existing.dueDate,
      });

      if (data.clauses || data.fields || data.title || data.description) {
        if (!data.summaryCards) {
          const summarized = await summarizeTemplateWithAI({
            title: existing.title,
            description: existing.description,
            category: existing.category,
            clauses: existing.clauses,
            fields: existing.fields,
          });
          existing.summaryCards = summarized.cards;
          existing.summaryDisclaimer = summarized.disclaimer;
        }
      }

      await existing.save();

      await recordAuditLog({
        templateId: existing._id,
        action: "TEMPLATE_UPDATED",
        previousStatus,
        newStatus: existing.status,
        performedBy: req.user!.id,
        performedByName: req.user!.name,
        performedByRole: req.user!.role,
        notes: `Updated template "${existing.title}"`,
      });

      res.status(200).json({ template: existing });
    } catch (err) {
      next(err);
    }
  }
);

// Admin/Reviewer: generate or refresh AI plain-language summary cards
router.post(
  "/:id/summarize",
  authenticate,
  authorize("admin", "reviewer"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const template = await Template.findById(req.params.id);
      if (!template) {
        res.status(404).json({ error: "Template not found" });
        return;
      }

      const summarized = await summarizeTemplateWithAI({
        title: template.title,
        description: template.description,
        category: template.category,
        clauses: template.clauses,
        fields: template.fields,
      });

      template.summaryCards = summarized.cards;
      template.summaryDisclaimer = summarized.disclaimer;
      await template.save();

      res.status(200).json({
        template,
        summarySource: summarized.source,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: publish template to Active status
router.patch(
  "/:id/publish",
  authenticate,
  authorize("admin"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const template = await Template.findById(req.params.id);
      if (!template) {
        res.status(404).json({ error: "Template not found" });
        return;
      }

      if (template.fields.length === 0) {
        res.status(400).json({
          error: "Template must have at least one field before publishing.",
        });
        return;
      }

      if (template.summaryCards.length === 0) {
        const summarized = await summarizeTemplateWithAI({
          title: template.title,
          description: template.description,
          category: template.category,
          clauses: template.clauses,
          fields: template.fields,
        });
        template.summaryCards = summarized.cards;
        template.summaryDisclaimer = summarized.disclaimer;
      }

      const previousStatus = template.status;
      template.status = "Active";
      await template.save();

      await recordAuditLog({
        templateId: template._id,
        action: "TEMPLATE_PUBLISHED",
        previousStatus,
        newStatus: "Active",
        performedBy: req.user!.id,
        performedByName: req.user!.name,
        performedByRole: req.user!.role,
        notes: `Published template "${template.title}"`,
      });

      await notifyAllActiveSigners({
        type: "TEMPLATE_ASSIGNED",
        title: `New Form Published: ${template.title}`,
        message: `${template.title} is now active and ready for your submission.`,
        relatedTemplateId: template._id,
      });

      res.status(200).json({ template });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: archive template
router.patch(
  "/:id/archive",
  authenticate,
  authorize("admin"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const template = await Template.findById(req.params.id);
      if (!template) {
        res.status(404).json({ error: "Template not found" });
        return;
      }

      const previousStatus = template.status;
      template.status = "Archived";
      await template.save();

      await recordAuditLog({
        templateId: template._id,
        action: "TEMPLATE_ARCHIVED",
        previousStatus,
        newStatus: "Archived",
        performedBy: req.user!.id,
        performedByName: req.user!.name,
        performedByRole: req.user!.role,
        notes: `Archived template "${template.title}"`,
      });

      res.status(200).json({ template });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
