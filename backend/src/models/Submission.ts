import mongoose, { Document, Schema } from "mongoose";

export type SubmissionStatus =
  | "Draft"
  | "Submitted"
  | "Under Review"
  | "Action Required"
  | "Approved"
  | "Rejected";

export interface IFieldIssue {
  key: string;
  label: string;
  reason: string;
  prompt: string;
}

export interface IValidationResult {
  isComplete: boolean;
  completenessScore: number;
  missingFields: IFieldIssue[];
  formatErrors: IFieldIssue[];
  claritySuggestions: string[];
  source: "llm" | "heuristic" | "backend";
  checkedAt: Date;
}

export interface ISubmissionComment {
  authorId: mongoose.Types.ObjectId;
  authorName: string;
  authorRole: string;
  message: string;
  visibility: "public" | "internal";
  createdAt: Date;
}

export interface ISubmission extends Document {
  templateId: mongoose.Types.ObjectId;
  templateTitle: string;
  signerId: mongoose.Types.ObjectId;
  signerName: string;
  signerEmail: string;
  responses: Record<string, unknown>;
  status: SubmissionStatus;
  validationResult: IValidationResult;
  hasMissingFields: boolean;
  assignedReviewerId?: mongoose.Types.ObjectId | null;
  internalNotes: string;
  signerVisibleNotes: string;
  comments: ISubmissionComment[];
  submittedAt?: Date | null;
  reviewedAt?: Date | null;
  decidedAt?: Date | null;
  dueDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const fieldIssueSchema = new Schema<IFieldIssue>(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    reason: { type: String, required: true },
    prompt: { type: String, required: true },
  },
  { _id: false }
);

const commentSchema = new Schema<ISubmissionComment>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
    message: { type: String, required: true },
    visibility: { type: String, enum: ["public", "internal"], default: "public" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const submissionSchema = new Schema<ISubmission>(
  {
    templateId: { type: Schema.Types.ObjectId, ref: "Template", required: true, index: true },
    templateTitle: { type: String, required: true },
    signerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    signerName: { type: String, required: true },
    signerEmail: { type: String, required: true },
    responses: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["Draft", "Submitted", "Under Review", "Action Required", "Approved", "Rejected"],
      default: "Draft",
      index: true,
    },
    validationResult: {
      isComplete: { type: Boolean, default: false },
      completenessScore: { type: Number, default: 0 },
      missingFields: { type: [fieldIssueSchema], default: [] },
      formatErrors: { type: [fieldIssueSchema], default: [] },
      claritySuggestions: { type: [String], default: [] },
      source: { type: String, enum: ["llm", "heuristic", "backend"], default: "backend" },
      checkedAt: { type: Date, default: Date.now },
    },
    hasMissingFields: { type: Boolean, default: true, index: true },
    assignedReviewerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    internalNotes: { type: String, default: "" },
    signerVisibleNotes: { type: String, default: "" },
    comments: { type: [commentSchema], default: [] },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    decidedAt: { type: Date, default: null },
    dueDate: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Submission = mongoose.model<ISubmission>("Submission", submissionSchema);
