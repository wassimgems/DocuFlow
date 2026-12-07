import mongoose from "mongoose";
import { AuditLog } from "../models/AuditLog";
import { Notification, NotificationType } from "../models/Notification";
import { SubmissionStatus } from "../models/Submission";
import { User } from "../models/User";

const ALLOWED_TRANSITIONS: Record<SubmissionStatus, SubmissionStatus[]> = {
  Draft: ["Submitted"],
  Submitted: ["Under Review", "Action Required", "Approved", "Rejected"],
  "Under Review": ["Action Required", "Approved", "Rejected"],
  "Action Required": ["Submitted", "Under Review"],
  Approved: [],
  Rejected: [],
};

export const canTransitionStatus = (
  fromStatus: SubmissionStatus,
  toStatus: SubmissionStatus
): boolean => {
  return ALLOWED_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
};

export const recordAuditLog = async (params: {
  submissionId?: string | mongoose.Types.ObjectId | null;
  templateId?: string | mongoose.Types.ObjectId | null;
  action: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  performedBy: string;
  performedByName: string;
  performedByRole: string;
  notes?: string;
}) => {
  return AuditLog.create({
    submissionId: params.submissionId || null,
    templateId: params.templateId || null,
    action: params.action,
    previousStatus: params.previousStatus ?? null,
    newStatus: params.newStatus ?? null,
    performedBy: params.performedBy,
    performedByName: params.performedByName,
    performedByRole: params.performedByRole,
    notes: params.notes || "",
  });
};

export const notifyUser = async (params: {
  recipientId: string | mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedSubmissionId?: string | mongoose.Types.ObjectId | null;
  relatedTemplateId?: string | mongoose.Types.ObjectId | null;
}) => {
  return Notification.create({
    recipientId: params.recipientId,
    type: params.type,
    title: params.title,
    message: params.message,
    relatedSubmissionId: params.relatedSubmissionId || null,
    relatedTemplateId: params.relatedTemplateId || null,
  });
};

export const notifyReviewersAndAdmins = async (params: {
  type: NotificationType;
  title: string;
  message: string;
  relatedSubmissionId?: string | mongoose.Types.ObjectId | null;
  relatedTemplateId?: string | mongoose.Types.ObjectId | null;
}) => {
  const staff = await User.find({
    role: { $in: ["admin", "reviewer"] },
    isActive: true,
  }).select("_id");

  if (staff.length === 0) return;

  await Notification.insertMany(
    staff.map((user) => ({
      recipientId: user._id,
      type: params.type,
      title: params.title,
      message: params.message,
      relatedSubmissionId: params.relatedSubmissionId || null,
      relatedTemplateId: params.relatedTemplateId || null,
    }))
  );
};

export const notifyAllActiveSigners = async (params: {
  type: NotificationType;
  title: string;
  message: string;
  relatedTemplateId?: string | mongoose.Types.ObjectId | null;
}) => {
  const signers = await User.find({ role: "signer", isActive: true }).select("_id");
  if (signers.length === 0) return;

  await Notification.insertMany(
    signers.map((signer) => ({
      recipientId: signer._id,
      type: params.type,
      title: params.title,
      message: params.message,
      relatedTemplateId: params.relatedTemplateId || null,
    }))
  );
};
