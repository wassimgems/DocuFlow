import { AuditLog, SubmissionStatus } from "@/features/submissions/types";

export interface DashboardMetrics {
  activeTemplates: number;
  totalTemplates: number;
  totalSubmissions: number;
  statusBreakdown: Record<SubmissionStatus, number>;
  missingWarningsCount: number;
  pendingReviews: number;
  approvalRate: number;
  avgReviewTimeHours: number;
  commonMissingFields: { label: string; count: number }[];
  recentActivity: AuditLog[];
}
