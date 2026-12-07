import mongoose, { Document, Schema } from "mongoose";

export interface IAuditLog extends Document {
  submissionId?: mongoose.Types.ObjectId | null;
  templateId?: mongoose.Types.ObjectId | null;
  action: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  performedBy: mongoose.Types.ObjectId;
  performedByName: string;
  performedByRole: string;
  notes: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    submissionId: { type: Schema.Types.ObjectId, ref: "Submission", default: null, index: true },
    templateId: { type: Schema.Types.ObjectId, ref: "Template", default: null, index: true },
    action: { type: String, required: true },
    previousStatus: { type: String, default: null },
    newStatus: { type: String, default: null },
    performedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    performedByName: { type: String, required: true },
    performedByRole: { type: String, required: true },
    notes: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);
