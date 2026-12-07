import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as submissionController from "./submission.controller";
import {
  commentSchema,
  transitionStatusSchema,
  updateResponsesSchema,
  upsertSubmissionSchema,
} from "./submission.validation";

const router = Router();

router.use(authenticate);

router.get("/", submissionController.listSubmissions);
router.get("/:id", submissionController.getSubmission);
router.post(
  "/",
  validate(upsertSubmissionSchema),
  submissionController.createSubmission
);
router.put(
  "/:id",
  validate(updateResponsesSchema),
  submissionController.updateResponses
);
router.post("/:id/validate", submissionController.validateSubmission);
router.post("/:id/submit", submissionController.submitSubmission);
router.patch(
  "/:id/status",
  authorize("admin", "reviewer"),
  validate(transitionStatusSchema),
  submissionController.transitionStatus
);
router.post(
  "/:id/comments",
  validate(commentSchema),
  submissionController.addComment
);
router.get("/:id/audit", submissionController.getSubmissionAudit);

export default router;
