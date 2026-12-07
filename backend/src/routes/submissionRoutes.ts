import { Response, Router } from "express";
import { z } from "zod";
import { authenticate, authorize, AuthRequest } from "../middleware/auth";
import { AuditLog } from "../models/AuditLog";
import {
  ISubmission,
  ISubmissionComment,
  Submission,
  SubmissionStatus,
} from "../models/Submission";
import { Template } from "../models/Template";
import { validateSubmissionWithAI } from "../services/aiClient";
import {
  canTransitionStatus,
  notifyReviewersAndAdmins,
  notifyUser,
  recordAuditLog,
} from "../services/workflowService";

const router = Router();

const upsertSubmissionSchema = z.object({
  templateId: z.string().min(1),
  responses: z.record(z.unknown()).default({}),
});

const updateResponsesSchema = z.object({
  responses: z.record(z.unknown()),
});

const transitionStatusSchema = z.object({
  status: z.enum(["Under Review", "Action Required", "Approved", "Rejected"]),
  notes: z.string().max(2000).optional().default(""),
  internalNotes: z.string().max(2000).optional(),
});

const commentSchema = z.object({
  message: z.string().min(1).max(2000),
  visibility: z.enum(["public", "internal"]).optional().default("public"),
});

/**
 * Strip internal reviewer notes and internal comments when returning to signers.
 */
const sanitizeForRole = (submission: ISubmission, role: string) => {
  const obj = submission.toObject();
  if (role === "signer") {
    delete obj.internalNotes;
    obj.comments = (obj.comments || []).filter(
      (c: ISubmissionComment) => c.visibility === "public"
    );
  }
  return obj;
};

// List submissions (Signers see only their own; Reviewers/Admins see all with filters)
router.get("/", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const filter: Record<string, unknown> = {};

    if (req.user!.role === "signer") {
      filter.signerId = req.user!.id;
    } else {
      if (req.query.status && typeof req.query.status === "string") {
        filter.status = req.query.status;
      }
      if (req.query.templateId && typeof req.query.templateId === "string") {
        filter.templateId = req.query.templateId;
      }
      if (req.query.hasMissingFields === "true") {
        filter.hasMissingFields = true;
      } else if (req.query.hasMissingFields === "false") {
        filter.hasMissingFields = false;
      }
      if (req.query.search && typeof req.query.search === "string") {
        const regex = new RegExp(req.query.search.trim(), "i");
        filter.$or = [
          { signerName: regex },
          { signerEmail: regex },
          { templateTitle: regex },
        ];
      }
      if (req.query.fromDate || req.query.toDate) {
        const createdAt: Record<string, Date> = {};
        if (typeof req.query.fromDate === "string" && req.query.fromDate) {
          createdAt.$gte = new Date(req.query.fromDate);
        }
        if (typeof req.query.toDate === "string" && req.query.toDate) {
          createdAt.$lte = new Date(req.query.toDate);
        }
        filter.createdAt = createdAt;
      }
    }

    const submissions = await Submission.find(filter).sort({ updatedAt: -1 });
    res.status(200).json({
      submissions: submissions.map((s) => sanitizeForRole(s, req.user!.role)),
    });
  } catch (err) {
    next(err);
  }
});

// Get single submission (ownership enforced for signers)
router.get("/:id", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      res.status(404).json({ error: "Submission not found" });
      return;
    }

    if (
      req.user!.role === "signer" &&
      submission.signerId.toString() !== req.user!.id
    ) {
      res.status(403).json({ error: "Forbidden: you can only access your own submissions" });
      return;
    }

    const template = await Template.findById(submission.templateId);
    res.status(200).json({
      submission: sanitizeForRole(submission, req.user!.role),
      template,
    });
  } catch (err) {
    next(err);
  }
});

// Create a Draft submission for an Active template
router.post("/", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const data = upsertSubmissionSchema.parse(req.body);
    const template = await Template.findById(data.templateId);

    if (!template || template.status !== "Active") {
      res.status(404).json({ error: "Active template not found" });
      return;
    }

    const validationResult = await validateSubmissionWithAI(
      template.fields,
      data.responses,
      template.clauses
    );

    const submission = await Submission.create({
      templateId: template._id,
      templateTitle: template.title,
      signerId: req.user!.id,
      signerName: req.user!.name,
      signerEmail: req.user!.email,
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
      performedBy: req.user!.id,
      performedByName: req.user!.name,
      performedByRole: req.user!.role,
      notes: "Started draft submission",
    });

    res.status(201).json({ submission: sanitizeForRole(submission, req.user!.role) });
  } catch (err) {
    next(err);
  }
});

// Save progress on a Draft or Action Required submission
router.put("/:id", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const data = updateResponsesSchema.parse(req.body);
    const submission = await Submission.findById(req.params.id);

    if (!submission) {
      res.status(404).json({ error: "Submission not found" });
      return;
    }

    if (
      req.user!.role === "signer" &&
      submission.signerId.toString() !== req.user!.id
    ) {
      res.status(403).json({ error: "Forbidden: cannot modify another user's submission" });
      return;
    }

    if (!["Draft", "Action Required"].includes(submission.status)) {
      res.status(400).json({
        error: `Cannot edit responses while submission is in '${submission.status}' status`,
      });
      return;
    }

    const template = await Template.findById(submission.templateId);
    if (!template) {
      res.status(404).json({ error: "Associated template not found" });
      return;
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

    res.status(200).json({ submission: sanitizeForRole(submission, req.user!.role) });
  } catch (err) {
    next(err);
  }
});

// Run missing-field validation explicitly without submitting
router.post(
  "/:id/validate",
  authenticate,
  async (req: AuthRequest, res: Response, next) => {
    try {
      const submission = await Submission.findById(req.params.id);
      if (!submission) {
        res.status(404).json({ error: "Submission not found" });
        return;
      }

      if (
        req.user!.role === "signer" &&
        submission.signerId.toString() !== req.user!.id
      ) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }

      const template = await Template.findById(submission.templateId);
      if (!template) {
        res.status(404).json({ error: "Associated template not found" });
        return;
      }

      const responses =
        req.body && typeof req.body.responses === "object"
          ? { ...submission.responses, ...req.body.responses }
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

      res.status(200).json({
        validationResult,
        submission: sanitizeForRole(submission, req.user!.role),
      });
    } catch (err) {
      next(err);
    }
  }
);

// Submit completed agreement/intake form (enforces required-field checks)
router.post("/:id/submit", authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      res.status(404).json({ error: "Submission not found" });
      return;
    }

    if (
      req.user!.role === "signer" &&
      submission.signerId.toString() !== req.user!.id
    ) {
      res.status(403).json({ error: "Forbidden: cannot submit another user's form" });
      return;
    }

    if (!canTransitionStatus(submission.status, "Submitted")) {
      res.status(400).json({
        error: `Cannot submit from status '${submission.status}'`,
      });
      return;
    }

    const template = await Template.findById(submission.templateId);
    if (!template) {
      res.status(404).json({ error: "Associated template not found" });
      return;
    }

    const updatedResponses =
      req.body && typeof req.body.responses === "object"
        ? { ...submission.responses, ...req.body.responses }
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
      // Save entered work without transitioning out of Draft / Action Required
      await submission.save();
      res.status(400).json({
        error: "Submission is incomplete. Please resolve missing or invalid fields before submitting.",
        validationResult,
        submission: sanitizeForRole(submission, req.user!.role),
      });
      return;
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
      performedBy: req.user!.id,
      performedByName: req.user!.name,
      performedByRole: req.user!.role,
      notes: "Completed intake form submitted for review",
    });

    await notifyReviewersAndAdmins({
      type: "NEW_SUBMISSION",
      title: `New Submission: ${submission.templateTitle}`,
      message: `${submission.signerName} submitted "${submission.templateTitle}" for review.`,
      relatedSubmissionId: submission._id,
      relatedTemplateId: submission.templateId,
    });

    res.status(200).json({ submission: sanitizeForRole(submission, req.user!.role) });
  } catch (err) {
    next(err);
  }
});

// Reviewer / Admin: transition approval stage
router.patch(
  "/:id/status",
  authenticate,
  authorize("admin", "reviewer"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const data = transitionStatusSchema.parse(req.body);
      const submission = await Submission.findById(req.params.id);

      if (!submission) {
        res.status(404).json({ error: "Submission not found" });
        return;
      }

      if (!canTransitionStatus(submission.status, data.status as SubmissionStatus)) {
        res.status(400).json({
          error: `Invalid status transition from '${submission.status}' to '${data.status}'`,
        });
        return;
      }

      if (
        (data.status === "Rejected" || data.status === "Action Required") &&
        !data.notes.trim()
      ) {
        res.status(400).json({
          error: `Reviewer notes are required when setting status to '${data.status}'`,
        });
        return;
      }

      const previousStatus = submission.status;
      submission.status = data.status as SubmissionStatus;
      submission.assignedReviewerId = req.user!
        .id as unknown as typeof submission.assignedReviewerId;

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
        performedBy: req.user!.id,
        performedByName: req.user!.name,
        performedByRole: req.user!.role,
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

      res.status(200).json({ submission: sanitizeForRole(submission, req.user!.role) });
    } catch (err) {
      next(err);
    }
  }
);

// Add clarification comment (Signers only public on own submissions; Reviewers/Admins public or internal)
router.post(
  "/:id/comments",
  authenticate,
  async (req: AuthRequest, res: Response, next) => {
    try {
      const data = commentSchema.parse(req.body);
      const submission = await Submission.findById(req.params.id);

      if (!submission) {
        res.status(404).json({ error: "Submission not found" });
        return;
      }

      if (
        req.user!.role === "signer" &&
        submission.signerId.toString() !== req.user!.id
      ) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }

      const visibility =
        req.user!.role === "signer" ? "public" : data.visibility;

      submission.comments.push({
        authorId: req.user!.id as unknown as typeof submission.signerId,
        authorName: req.user!.name,
        authorRole: req.user!.role,
        message: data.message,
        visibility,
        createdAt: new Date(),
      });

      await submission.save();

      res.status(201).json({ submission: sanitizeForRole(submission, req.user!.role) });
    } catch (err) {
      next(err);
    }
  }
);

// Submission audit timeline
router.get(
  "/:id/audit",
  authenticate,
  async (req: AuthRequest, res: Response, next) => {
    try {
      const submission = await Submission.findById(req.params.id);
      if (!submission) {
        res.status(404).json({ error: "Submission not found" });
        return;
      }

      if (
        req.user!.role === "signer" &&
        submission.signerId.toString() !== req.user!.id
      ) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }

      const logs = await AuditLog.find({ submissionId: submission._id }).sort({
        createdAt: 1,
      });

      res.status(200).json({ logs });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
