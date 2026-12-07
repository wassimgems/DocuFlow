import mongoose, { Document, Schema } from "mongoose";

export type TemplateStatus = "Draft" | "Active" | "Archived";
export type FieldType = "text" | "textarea" | "email" | "number" | "date" | "checkbox" | "select";
export type ClauseCategory =
  | "payment"
  | "confidentiality"
  | "deliverables"
  | "termination"
  | "liability"
  | "general";
export type SummaryCardType = "key_term" | "obligation" | "requirement" | "info";

export interface IConditionalRule {
  fieldKey: string;
  equals: string | number | boolean;
}

export interface ITemplateField {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  helperText?: string;
  options?: string[];
  conditionalOn?: IConditionalRule | null;
}

export interface ITemplateClause {
  clauseKey: string;
  title: string;
  originalText: string;
  plainSummary: string;
  category: ClauseCategory;
  isKeyObligation: boolean;
}

export interface ISummaryCard {
  cardId: string;
  title: string;
  summary: string;
  cardType: SummaryCardType;
  highlights: string[];
}

export interface ITemplate extends Document {
  title: string;
  category: string;
  description: string;
  purpose?: string;
  status: TemplateStatus;
  draftText?: string;
  clauses: ITemplateClause[];
  fields: ITemplateField[];
  summaryCards: ISummaryCard[];
  summaryDisclaimer: string;
  approvalWorkflow: {
    requiredStages: string[];
    requireReviewerNotesOnReject: boolean;
  };
  dueDate?: Date | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const clauseSchema = new Schema<ITemplateClause>(
  {
    clauseKey: { type: String, required: true },
    title: { type: String, required: true },
    originalText: { type: String, required: true },
    plainSummary: { type: String, required: true },
    category: {
      type: String,
      enum: ["payment", "confidentiality", "deliverables", "termination", "liability", "general"],
      default: "general",
    },
    isKeyObligation: { type: Boolean, default: true },
  },
  { _id: false }
);

const fieldSchema = new Schema<ITemplateField>(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: {
      type: String,
      enum: ["text", "textarea", "email", "number", "date", "checkbox", "select"],
      default: "text",
    },
    required: { type: Boolean, default: true },
    placeholder: { type: String, default: "" },
    helperText: { type: String, default: "" },
    options: { type: [String], default: [] },
    conditionalOn: {
      type: new Schema(
        {
          fieldKey: { type: String, required: true },
          equals: { type: Schema.Types.Mixed, required: true },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { _id: false }
);

const summaryCardSchema = new Schema<ISummaryCard>(
  {
    cardId: { type: String, required: true },
    title: { type: String, required: true },
    summary: { type: String, required: true },
    cardType: {
      type: String,
      enum: ["key_term", "obligation", "requirement", "info"],
      default: "info",
    },
    highlights: { type: [String], default: [] },
  },
  { _id: false }
);

const templateSchema = new Schema<ITemplate>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    category: { type: String, required: true, trim: true, default: "Agreement" },
    description: { type: String, required: true, trim: true },
    purpose: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["Draft", "Active", "Archived"],
      default: "Draft",
    },
    draftText: { type: String, default: "" },
    clauses: { type: [clauseSchema], default: [] },
    fields: { type: [fieldSchema], default: [] },
    summaryCards: { type: [summaryCardSchema], default: [] },
    summaryDisclaimer: {
      type: String,
      default:
        "This plain-language summary is provided to aid understanding and does not constitute formal legal advice.",
    },
    approvalWorkflow: {
      requiredStages: {
        type: [String],
        default: ["Submitted", "Under Review", "Approved"],
      },
      requireReviewerNotesOnReject: { type: Boolean, default: true },
    },
    dueDate: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const Template = mongoose.model<ITemplate>("Template", templateSchema);
