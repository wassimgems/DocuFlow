import mongoose, { Document, Schema } from "mongoose";

export type NotificationType =
  | "NEW_SUBMISSION"
  | "MISSING_FIELD_FLAG"
  | "ACTION_REQUIRED"
  | "APPROVED"
  | "REJECTED"
  | "TEMPLATE_ASSIGNED"
  | "SYSTEM";

export interface INotification extends Document {
  recipientId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedSubmissionId?: mongoose.Types.ObjectId | null;
  relatedTemplateId?: mongoose.Types.ObjectId | null;
  isRead: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: [
        "NEW_SUBMISSION",
        "MISSING_FIELD_FLAG",
        "ACTION_REQUIRED",
        "APPROVED",
        "REJECTED",
        "TEMPLATE_ASSIGNED",
        "SYSTEM",
      ],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    relatedSubmissionId: { type: Schema.Types.ObjectId, ref: "Submission", default: null },
    relatedTemplateId: { type: Schema.Types.ObjectId, ref: "Template", default: null },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Notification = mongoose.model<INotification>("Notification", notificationSchema);
