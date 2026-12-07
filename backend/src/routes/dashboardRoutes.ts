import { Response, Router } from "express";
import { authenticate, AuthRequest } from "../middleware/auth";
import { AuditLog } from "../models/AuditLog";
import { Submission, SubmissionStatus } from "../models/Submission";
import { Template } from "../models/Template";

const router = Router();

const ALL_STATUSES: SubmissionStatus[] = [
  "Draft",
  "Submitted",
  "Under Review",
  "Action Required",
  "Approved",
  "Rejected",
];

router.get(
  "/metrics",
  authenticate,
  async (req: AuthRequest, res: Response, next) => {
    try {
      const isSigner = req.user!.role === "signer";
      const submissionFilter = isSigner ? { signerId: req.user!.id } : {};

      const [activeTemplates, totalTemplates, submissions] = await Promise.all([
        Template.countDocuments({ status: "Active" }),
        isSigner ? Template.countDocuments({ status: "Active" }) : Template.countDocuments(),
        Submission.find(submissionFilter).sort({ updatedAt: -1 }),
      ]);

      const statusBreakdown: Record<SubmissionStatus, number> = {
        Draft: 0,
        Submitted: 0,
        "Under Review": 0,
        "Action Required": 0,
        Approved: 0,
        Rejected: 0,
      };

      const missingFieldCounts: Record<string, number> = {};
      let missingWarningsCount = 0;
      let totalReviewHours = 0;
      let decidedCount = 0;

      for (const sub of submissions) {
        if (ALL_STATUSES.includes(sub.status)) {
          statusBreakdown[sub.status] += 1;
        }
        if (sub.hasMissingFields) {
          missingWarningsCount += 1;
        }
        for (const missing of sub.validationResult?.missingFields || []) {
          missingFieldCounts[missing.label] =
            (missingFieldCounts[missing.label] || 0) + 1;
        }
        if (sub.submittedAt && sub.decidedAt) {
          const diffMs =
            new Date(sub.decidedAt).getTime() - new Date(sub.submittedAt).getTime();
          if (diffMs >= 0) {
            totalReviewHours += diffMs / (1000 * 60 * 60);
            decidedCount += 1;
          }
        }
      }

      const pendingReviews =
        statusBreakdown.Submitted + statusBreakdown["Under Review"];
      const totalDecided = statusBreakdown.Approved + statusBreakdown.Rejected;
      const approvalRate =
        totalDecided > 0
          ? Math.round((statusBreakdown.Approved / totalDecided) * 100)
          : 0;
      const avgReviewTimeHours =
        decidedCount > 0
          ? Number((totalReviewHours / decidedCount).toFixed(1))
          : 0;

      const commonMissingFields = Object.entries(missingFieldCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([label, count]) => ({ label, count }));

      const recentActivity = isSigner
        ? await AuditLog.find({ performedBy: req.user!.id })
            .sort({ createdAt: -1 })
            .limit(12)
        : await AuditLog.find().sort({ createdAt: -1 }).limit(15);

      res.status(200).json({
        activeTemplates,
        totalTemplates,
        totalSubmissions: submissions.length,
        statusBreakdown,
        missingWarningsCount,
        pendingReviews,
        approvalRate,
        avgReviewTimeHours,
        commonMissingFields,
        recentActivity,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
