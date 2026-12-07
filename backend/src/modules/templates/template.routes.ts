import { Router } from "express";
import multer from "multer";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as templateController from "./template.controller";
import { templateCreateSchema, templateUpdateSchema } from "./template.validation";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

router.get("/", authenticate, templateController.listTemplates);

router.post(
  "/extract",
  authenticate,
  authorize("admin", "reviewer"),
  upload.single("draftFile"),
  templateController.extractDraft
);

router.get("/:id", authenticate, templateController.getTemplate);

router.post(
  "/",
  authenticate,
  authorize("admin"),
  validate(templateCreateSchema),
  templateController.createTemplate
);

router.put(
  "/:id",
  authenticate,
  authorize("admin"),
  validate(templateUpdateSchema),
  templateController.updateTemplate
);

router.post(
  "/:id/summarize",
  authenticate,
  authorize("admin", "reviewer"),
  templateController.summarizeTemplate
);

router.patch(
  "/:id/publish",
  authenticate,
  authorize("admin"),
  templateController.publishTemplate
);

router.patch(
  "/:id/archive",
  authenticate,
  authorize("admin"),
  templateController.archiveTemplate
);

export default router;
