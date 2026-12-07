import mongoose from "mongoose";
import { AuditLog } from "./auditLog.model";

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
