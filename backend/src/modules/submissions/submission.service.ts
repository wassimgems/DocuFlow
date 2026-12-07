import {
  BadRequestError,
  NotFoundError,
} from "../../shared/errors/AppError";
import { validateSubmissionWithAI } from "../../shared/services/aiClient";
import {
  canTransitionStatus,
  notifyReviewersAndAdmins,
  notifyUser,
  recordAuditLog,
} from "../../shared/services/workflowService";
import { AuditLog } from "../audit/auditLog.model";
import { Template } from "../templates/template.model";
import { Submission, SubmissionStatus } from "./submission.model";
import {
  assertCanAccessSubmission,
  sanitizeSubmissionForRole,
} from "./submission.policy";
import {
  CommentInput,
  TransitionStatusInput,
  UpdateResponsesInput,
  UpsertSubmissionInput,
} from "./submission.validation";

interface Actor {
  id: string;
  name: string;
  email: string;
  role: string;
}

export const listSubmissions = async (
  actor: Actor,
  query: Record<string, unknown>
) => {
  const filter: Record<string, unknown> = {};

  if (actor.role === "signer") {
    filter.signerId = actor.id;
  } else {
    if (query.status && typeof query.status === "string") {
      filter.status = query.status;
    }
    if (query.templateId && typeof query.templateId === "string") {
      filter.templateId = query.templateId;
    }
    if (query.hasMissingFields === "true") {
      filter.hasMissingFields = true;
    } else if (query.hasMissingFields === "false") {
      filter.hasMissingFields = false;
    }
    if (query.search && typeof query.search === "string") {
      const regex = new RegExp(query.search.trim(), "i");
      filter.$or = [
        { signerName: regex },
        { signerEmail: regex },
        { templateTitle: regex },
      ];
    }
    if (query.fromDate || query.toDate) {
      const createdAt: Record<string, Date> = {};
      if (typeof query.fromDate === "string" && query.fromDate) {
        createdAt.$gte = new Date(query.fromDate);
      }
      if (typeof query.toDate === "string" && query.toDate) {
        createdAt.$lte = new Date(query.toDate);
      }
      filter.createdAt = createdAt;
    }
  }

  const submissions = await Submission.find(filter).sort({ updatedAt: -1 });
  return submissions.map((s) => sanitizeSubmissionForRole(s, actor.role));
};

export const getSubmission = async (id: string, actor: Actor) => {
  const submission = await Submission.findById(id);
  if (!submission) {
    throw new NotFoundError("Submission not found");
  }

  assertCanAccessSubmission(submission, actor);
  const template = await Template.findById(submission.templateId);

  return {
    submission: sanitizeSubmissionForRole(submission, actor.role),
    template,
  };
};

export const createSubmission = async (
  data: UpsertSubmissionInput,
  actor: Actor
) => {
  const template = await Template.findById(data.templateId);
  if (!template || template.status !== "Active") {
    throw new NotFoundError("Active template not found");
  }

  const validationResult = await validateSubmissionWithAI(
    template.fields,
    data.responses,
    template.clauses
  );

  const submission = await Submission.create({
    templateId: template._id,
    templateTitle: template.title,
    signerId: actor.id,
    signerName: actor.name,
    signerEmail: actor.email,
    responses: data.responses,
    status: "Draft",
    validationResult,
    hasMissingFields: !validationResult.isComplete,
    dueDate: template.dueDate || null,
  });

  await recordAuditLog({
    submissionId: submission._id,
    templateId: template._id,
    action: "SUBMISSION_DRAFT_CREATED",
    newStatus: "Draft",
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: "Started draft submission",
  });

  return sanitizeSubmissionForRole(submission, actor.role);
};

export const updateResponses = async (
  id: string,
  data: UpdateResponsesInput,
  actor: Actor
) => {
  const submission = await Submission.findById(id);
  if (!submission) {
    throw new NotFoundError("Submission not found");
  }

  assertCanAccessSubmission(
    submission,
    actor,
    "Forbidden: cannot modify another user's submission"
  );

  if (!["Draft", "Action Required"].includes(submission.status)) {
    throw new BadRequestError(
      `Cannot edit responses while submission is in '${submission.status}' status`
    );
  }

  const template = await Template.findById(submission.templateId);
  if (!template) {
    throw new NotFoundError("Associated template not found");
  }

  submission.responses = { ...submission.responses, ...data.responses };
  const validationResult = await validateSubmissionWithAI(
    template.fields,
    submission.responses,
    template.clauses
  );
  submission.validationResult = validationResult;
  submission.hasMissingFields = !validationResult.isComplete;
  await submission.save();

  return sanitizeSubmissionForRole(submission, actor.role);
};

export const validateSubmission = async (
  id: string,
  incomingResponses: Record<string, unknown> | undefined,
  actor: Actor
) => {
  const submission = await Submission.findById(id);
  if (!submission) {
    throw new NotFoundError("Submission not found");
  }

  assertCanAccessSubmission(submission, actor, "Forbidden");

  const template = await Template.findById(submission.templateId);
  if (!template) {
    throw new NotFoundError("Associated template not found");
  }

  const responses =
    incomingResponses && typeof incomingResponses === "object"
      ? { ...submission.responses, ...incomingResponses }
      : submission.responses;

  const validationResult = await validateSubmissionWithAI(
    template.fields,
    responses,
    template.clauses
  );

  submission.responses = responses;
  submission.validationResult = validationResult;
  submission.hasMissingFields = !validationResult.isComplete;
  await submission.save();

  return {
    validationResult,
    submission: sanitizeSubmissionForRole(submission, actor.role),
  };
};

export const submitSubmission = async (
  id: string,
  incomingResponses: Record<string, unknown> | undefined,
  actor: Actor
) => {
  const submission = await Submission.findById(id);
  if (!submission) {
    throw new NotFoundError("Submission not found");
  }

  assertCanAccessSubmission(
    submission,
    actor,
    "Forbidden: cannot submit another user's form"
  );

  if (!canTransitionStatus(submission.status, "Submitted")) {
    throw new BadRequestError(`Cannot submit from status '${submission.status}'`);
  }

  const template = await Template.findById(submission.templateId);
  if (!template) {
    throw new NotFoundError("Associated template not found");
  }

  const updatedResponses =
    incomingResponses && typeof incomingResponses === "object"
      ? { ...submission.responses, ...incomingResponses }
      : submission.responses;

  const validationResult = await validateSubmissionWithAI(
    template.fields,
    updatedResponses,
    template.clauses
  );

  submission.responses = updatedResponses;
  submission.validationResult = validationResult;
  submission.hasMissingFields = !validationResult.isComplete;

  if (!validationResult.isComplete) {
    await submission.save();
    return {
      incomplete: true as const,
      validationResult,
      submission: sanitizeSubmissionForRole(submission, actor.role),
    };
  }

  const previousStatus = submission.status;
  submission.status = "Submitted";
  submission.submittedAt = new Date();
  await submission.save();

  await recordAuditLog({
    submissionId: submission._id,
    templateId: submission.templateId,
    action: "STATUS_TRANSITION",
    previousStatus,
    newStatus: "Submitted",
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: "Completed intake form submitted for review",
  });

  await notifyReviewersAndAdmins({
    type: "NEW_SUBMISSION",
    title: `New Submission: ${submission.templateTitle}`,
    message: `${submission.signerName} submitted "${submission.templateTitle}" for review.`,
    relatedSubmissionId: submission._id,
    relatedTemplateId: submission.templateId,
  });

  return {
    incomplete: false as const,
    submission: sanitizeSubmissionForRole(submission, actor.role),
  };
};

export const transitionStatus = async (
  id: string,
  data: TransitionStatusInput,
  actor: Actor
) => {
  const submission = await Submission.findById(id);
  if (!submission) {
    throw new NotFoundError("Submission not found");
  }

  if (!canTransitionStatus(submission.status, data.status as SubmissionStatus)) {
    throw new BadRequestError(
      `Invalid status transition from '${submission.status}' to '${data.status}'`
    );
  }

  if (
    (data.status === "Rejected" || data.status === "Action Required") &&
    !data.notes.trim()
  ) {
    throw new BadRequestError(
      `Reviewer notes are required when setting status to '${data.status}'`
    );
  }

  const previousStatus = submission.status;
  submission.status = data.status as SubmissionStatus;
  submission.assignedReviewerId =
    actor.id as unknown as typeof submission.assignedReviewerId;

  if (data.notes.trim()) {
    submission.signerVisibleNotes = data.notes.trim();
  }
  if (data.internalNotes !== undefined) {
    submission.internalNotes = data.internalNotes;
  }

  if (data.status === "Under Review") {
    submission.reviewedAt = new Date();
  }
  if (data.status === "Approved" || data.status === "Rejected") {
    submission.decidedAt = new Date();
  }
  if (data.status === "Action Required") {
    submission.hasMissingFields = true;
  }

  await submission.save();

  await recordAuditLog({
    submissionId: submission._id,
    templateId: submission.templateId,
    action: "STATUS_TRANSITION",
    previousStatus,
    newStatus: submission.status,
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: data.notes || `Moved to ${submission.status}`,
  });

  if (data.status === "Action Required") {
    await notifyUser({
      recipientId: submission.signerId,
      type: "ACTION_REQUIRED",
      title: `Action Required: ${submission.templateTitle}`,
      message: data.notes,
      relatedSubmissionId: submission._id,
      relatedTemplateId: submission.templateId,
    });
  } else if (data.status === "Approved") {
    await notifyUser({
      recipientId: submission.signerId,
      type: "APPROVED",
      title: `Approved: ${submission.templateTitle}`,
      message:
        data.notes || `Your submission for "${submission.templateTitle}" was approved.`,
      relatedSubmissionId: submission._id,
      relatedTemplateId: submission.templateId,
    });
  } else if (data.status === "Rejected") {
    await notifyUser({
      recipientId: submission.signerId,
      type: "REJECTED",
      title: `Rejected: ${submission.templateTitle}`,
      message: data.notes,
      relatedSubmissionId: submission._id,
      relatedTemplateId: submission.templateId,
    });
  }

  return sanitizeSubmissionForRole(submission, actor.role);
};

export const addComment = async (
  id: string,
  data: CommentInput,
  actor: Actor
) => {
  const submission = await Submission.findById(id);
  if (!submission) {
    throw new NotFoundError("Submission not found");
  }

  assertCanAccessSubmission(submission, actor, "Forbidden");

  const visibility = actor.role === "signer" ? "public" : data.visibility;
  submission.comments.push({
    authorId: actor.id as unknown as typeof submission.signerId,
    authorName: actor.name,
    authorRole: actor.role,
    message: data.message,
    visibility,
    createdAt: new Date(),
  });

  await submission.save();
  return sanitizeSubmissionForRole(submission, actor.role);
};

export const getSubmissionAudit = async (id: string, actor: Actor) => {
  const submission = await Submission.findById(id);
  if (!submission) {
    throw new NotFoundError("Submission not found");
  }

  assertCanAccessSubmission(submission, actor, "Forbidden");

  return AuditLog.find({ submissionId: submission._id }).sort({ createdAt: 1 });
};
