import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../../shared/errors/AppError";
import {
  extractDraftWithAI,
  summarizeTemplateWithAI,
} from "../../shared/services/aiClient";
import {
  notifyAllActiveSigners,
  recordAuditLog,
} from "../../shared/services/workflowService";
import { Template } from "./template.model";
import { TemplateCreateInput, TemplateUpdateInput } from "./template.validation";

export const listTemplates = async (
  role: string,
  query: { status?: unknown; category?: unknown }
) => {
  const filter: Record<string, unknown> = {};
  if (role === "signer") {
    filter.status = "Active";
  } else if (query.status && typeof query.status === "string") {
    filter.status = query.status;
  }

  if (query.category && typeof query.category === "string") {
    filter.category = query.category;
  }

  return Template.find(filter).sort({ updatedAt: -1 });
};

export const extractDraft = async (params: {
  draftText: string;
  title?: string;
  category?: string;
}) => {
  if (!params.draftText || params.draftText.trim().length < 10) {
    throw new BadRequestError(
      "Please provide at least 10 characters of draft text or upload a text/markdown draft file."
    );
  }

  return extractDraftWithAI({
    draftText: params.draftText,
    title: params.title,
    category: params.category,
  });
};

export const getTemplateById = async (id: string, role: string) => {
  const template = await Template.findById(id);
  if (!template) {
    throw new NotFoundError("Template not found");
  }
  if (role === "signer" && template.status !== "Active") {
    throw new ForbiddenError("Signers can only access active templates");
  }
  return template;
};

export const createTemplate = async (
  data: TemplateCreateInput,
  actor: { id: string; name: string; role: string }
) => {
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
    createdBy: actor.id,
  });

  await recordAuditLog({
    templateId: template._id,
    action: "TEMPLATE_CREATED",
    newStatus: template.status,
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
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

  return template;
};

export const updateTemplate = async (
  id: string,
  data: TemplateUpdateInput,
  actor: { id: string; name: string; role: string }
) => {
  const existing = await Template.findById(id);
  if (!existing) {
    throw new NotFoundError("Template not found");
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
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: `Updated template "${existing.title}"`,
  });

  return existing;
};

export const summarizeTemplate = async (id: string) => {
  const template = await Template.findById(id);
  if (!template) {
    throw new NotFoundError("Template not found");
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

  return { template, summarySource: summarized.source };
};

export const publishTemplate = async (
  id: string,
  actor: { id: string; name: string; role: string }
) => {
  const template = await Template.findById(id);
  if (!template) {
    throw new NotFoundError("Template not found");
  }

  if (template.fields.length === 0) {
    throw new BadRequestError("Template must have at least one field before publishing.");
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
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: `Published template "${template.title}"`,
  });

  await notifyAllActiveSigners({
    type: "TEMPLATE_ASSIGNED",
    title: `New Form Published: ${template.title}`,
    message: `${template.title} is now active and ready for your submission.`,
    relatedTemplateId: template._id,
  });

  return template;
};

export const archiveTemplate = async (
  id: string,
  actor: { id: string; name: string; role: string }
) => {
  const template = await Template.findById(id);
  if (!template) {
    throw new NotFoundError("Template not found");
  }

  const previousStatus = template.status;
  template.status = "Archived";
  await template.save();

  await recordAuditLog({
    templateId: template._id,
    action: "TEMPLATE_ARCHIVED",
    previousStatus,
    newStatus: "Archived",
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: `Archived template "${template.title}"`,
  });

  return template;
};
