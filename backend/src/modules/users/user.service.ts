import bcrypt from "bcryptjs";
import { z } from "zod";
import { ConflictError, NotFoundError } from "../../shared/errors/AppError";
import { recordAuditLog } from "../audit/audit.service";
import { User } from "./user.model";

export const adminCreateUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  role: z.enum(["admin", "reviewer", "signer"]),
  organization: z.string().max(120).optional().default(""),
});

export const adminUpdateUserSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  role: z.enum(["admin", "reviewer", "signer"]).optional(),
  isActive: z.boolean().optional(),
  organization: z.string().max(120).optional(),
});

export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;

export const listUsers = async () => {
  return User.find().select("-passwordHash").sort({ createdAt: -1 });
};

export const createUser = async (
  data: AdminCreateUserInput,
  actor: { id: string; name: string; role: string }
) => {
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) {
    throw new ConflictError("Email already in use");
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
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: `Created ${created.role} user ${created.email}`,
  });

  return {
    id: created._id.toString(),
    name: created.name,
    email: created.email,
    role: created.role,
    organization: created.organization,
    isActive: created.isActive,
  };
};

export const updateUser = async (
  userId: string,
  updates: AdminUpdateUserInput,
  actor: { id: string; name: string; role: string }
) => {
  const user = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  }).select("-passwordHash");

  if (!user) {
    throw new NotFoundError("User not found");
  }

  await recordAuditLog({
    action: "USER_UPDATED",
    performedBy: actor.id,
    performedByName: actor.name,
    performedByRole: actor.role,
    notes: `Updated user ${user.email} (${JSON.stringify(updates)})`,
  });

  return user;
};
