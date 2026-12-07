import { NextFunction, Request, Response } from "express";
import * as userService from "./user.service";

export const listUsers = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const users = await userService.listUsers();
    res.status(200).json({ users });
  } catch (err) {
    next(err);
  }
};

export const createUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await userService.createUser(req.body, req.user!);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
};

export const updateUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await userService.updateUser(String(req.params.id), req.body, req.user!);
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
};
