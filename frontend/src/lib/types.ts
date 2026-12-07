export type UserRole = "admin" | "reviewer" | "signer";

export interface User {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
  organization?: string;
  isActive?: boolean;
}

export type FieldType =
  | "text"
  | "textarea"
  | "email"
  | "number"
  | "date"
  | "checkbox"
  | "select";

export interface ConditionalRule {
  fieldKey: string;
  equals: string | number | boolean;
}

export interface TemplateField {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  helperText?: string;
  options?: string[];
  conditionalOn?: ConditionalRule | null;
}

export interface TemplateClause {
  clauseKey: string;
  title: string;
  originalText: string;
  plainSummary: string;
  category:
    | "payment"
    | "confidentiality"
    | "deliverables"
    | "termination"
    | "liability"
    | "general";
  isKeyObligation: boolean;
}

export interface SummaryCard {
  cardId: string;
  title: string;
  summary: string;
  cardType: "key_term" | "obligation" | "requirement" | "info";
  highlights: string[];
}

export interface Template {
  _id: string;
  title: string;
  category: string;
  description: string;
  purpose?: string;
  status: "Draft" | "Active" | "Archived";
  draftText?: string;
  clauses: TemplateClause[];
  fields: TemplateField[];
  summaryCards: SummaryCard[];
  summaryDisclaimer: string;
  dueDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SubmissionStatus =
  | "Draft"
  | "Submitted"
  | "Under Review"
  | "Action Required"
  | "Approved"
  | "Rejected";

export interface FieldIssue {
  key: string;
  label: string;
  reason: string;
  prompt: string;
}

export interface ValidationResult {
  isComplete: boolean;
  completenessScore: number;
  missingFields: FieldIssue[];
  formatErrors: FieldIssue[];
  claritySuggestions: string[];
  source?: string;
  checkedAt?: string;
}

export interface SubmissionComment {
  authorId: string;
  authorName: string;
  authorRole: string;
  message: string;
  visibility: "public" | "internal";
  createdAt: string;
}

export interface Submission {
  _id: string;
  templateId: string;
  templateTitle: string;
  signerId: string;
  signerName: string;
  signerEmail: string;
  responses: Record<string, unknown>;
  status: SubmissionStatus;
  validationResult: ValidationResult;
  hasMissingFields: boolean;
  internalNotes?: string;
  signerVisibleNotes: string;
  comments: SubmissionComment[];
  submittedAt?: string | null;
  reviewedAt?: string | null;
  decidedAt?: string | null;
  dueDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  _id: string;
  submissionId?: string | null;
  templateId?: string | null;
  action: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  performedByName: string;
  performedByRole: string;
  notes: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  relatedSubmissionId?: string | null;
  relatedTemplateId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardMetrics {
  activeTemplates: number;
  totalTemplates: number;
  totalSubmissions: number;
  statusBreakdown: Record<SubmissionStatus, number>;
  missingWarningsCount: number;
  pendingReviews: number;
  approvalRate: number;
  avgReviewTimeHours: number;
  commonMissingFields: Array<{ label: string; count: number }>;
  recentActivity: AuditLog[];
}
