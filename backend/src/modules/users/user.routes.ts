import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as userController from "./user.controller";
import { adminCreateUserSchema, adminUpdateUserSchema } from "./user.service";

const router = Router();

router.use(authenticate, authorize("admin"));

router.get("/", userController.listUsers);
router.post("/", validate(adminCreateUserSchema), userController.createUser);
router.patch("/:id", validate(adminUpdateUserSchema), userController.updateUser);

export default router;
