import bcrypt from "bcryptjs";
import { Router, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import {
  authenticate,
  authorize,
  AuthRequest,
  getJwtSecret,
} from "../middleware/auth";
import { User } from "../models/User";
import { recordAuditLog } from "../services/workflowService";

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  organization: z.string().max(120).optional().default(""),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const adminCreateUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  role: z.enum(["admin", "reviewer", "signer"]),
  organization: z.string().max(120).optional().default(""),
});

const adminUpdateUserSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  role: z.enum(["admin", "reviewer", "signer"]).optional(),
  isActive: z.boolean().optional(),
  organization: z.string().max(120).optional(),
});

const signToken = (userId: string, role: string): string => {
  return jwt.sign({ userId, role }, getJwtSecret(), {
    expiresIn: (process.env.JWT_EXPIRES_IN || "7d") as jwt.SignOptions["expiresIn"],
  });
};

// Public signer registration
router.post("/register", async (req, res: Response, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: data.email.toLowerCase() });
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await User.create({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash,
      role: "signer",
      organization: data.organization,
      isActive: true,
    });

    const token = signToken(user._id.toString(), user.role);
    res.status(201).json({
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        organization: user.organization,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Login for all roles
router.post("/login", async (req, res: Response, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() });
    if (!user) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: "Account is deactivated. Contact your workspace admin." });
      return;
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const token = signToken(user._id.toString(), user.role);
    res.status(200).json({
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        organization: user.organization,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Current authenticated profile
router.get("/me", authenticate, async (req: AuthRequest, res: Response) => {
  res.status(200).json({ user: req.user });
});

// Admin: list all workspace users
router.get(
  "/users",
  authenticate,
  authorize("admin"),
  async (_req: AuthRequest, res: Response, next) => {
    try {
      const users = await User.find().select("-passwordHash").sort({ createdAt: -1 });
      res.status(200).json({ users });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: create reviewer, admin, or signer account
router.post(
  "/users",
  authenticate,
  authorize("admin"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const data = adminCreateUserSchema.parse(req.body);
      const existing = await User.findOne({ email: data.email.toLowerCase() });
      if (existing) {
        res.status(409).json({ error: "Email already in use" });
        return;
      }

      const passwordHash = await bcrypt.hash(data.password, 10);
      const created = await User.create({
        name: data.name,
        email: data.email.toLowerCase(),
        passwordHash,
        role: data.role,
        organization: data.organization,
        isActive: true,
      });

      await recordAuditLog({
        action: "USER_CREATED",
        performedBy: req.user!.id,
        performedByName: req.user!.name,
        performedByRole: req.user!.role,
        notes: `Created ${created.role} user ${created.email}`,
      });

      res.status(201).json({
        user: {
          id: created._id.toString(),
          name: created.name,
          email: created.email,
          role: created.role,
          organization: created.organization,
          isActive: created.isActive,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: update role or active status
router.patch(
  "/users/:id",
  authenticate,
  authorize("admin"),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const updates = adminUpdateUserSchema.parse(req.body);
      const user = await User.findByIdAndUpdate(req.params.id, updates, {
        new: true,
        runValidators: true,
      }).select("-passwordHash");

      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      await recordAuditLog({
        action: "USER_UPDATED",
        performedBy: req.user!.id,
        performedByName: req.user!.name,
        performedByRole: req.user!.role,
        notes: `Updated user ${user.email} (${JSON.stringify(updates)})`,
      });

      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
