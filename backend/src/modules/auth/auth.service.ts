import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from "../../shared/errors/AppError";
import { User } from "../users/user.model";
import { LoginInput, RegisterInput } from "./auth.validation";

const signToken = (userId: string, role: string): string => {
  return jwt.sign({ userId, role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });
};

export const registerSigner = async (data: RegisterInput) => {
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) {
    throw new ConflictError("An account with this email already exists");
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
  return {
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      organization: user.organization,
    },
  };
};

export const loginUser = async (data: LoginInput) => {
  const user = await User.findOne({ email: data.email.toLowerCase() });
  if (!user) {
    throw new UnauthorizedError("Invalid email or password");
  }
  if (!user.isActive) {
    throw new ForbiddenError("Account is deactivated. Contact your workspace admin.");
  }

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const token = signToken(user._id.toString(), user.role);
  return {
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      organization: user.organization,
    },
  };
};
