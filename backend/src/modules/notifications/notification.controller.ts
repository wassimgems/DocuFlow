import { NextFunction, Request, Response } from "express";
import * as notificationService from "./notification.service";

export const listNotifications = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await notificationService.listNotifications(req.user!.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const markAsRead = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const notification = await notificationService.markAsRead(
      String(req.params.id),
      req.user!.id
    );
    res.status(200).json({ notification });
  } catch (err) {
    next(err);
  }
};

export const markAllAsRead = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await notificationService.markAllAsRead(req.user!.id);
    res.status(200).json({ message: "All notifications marked as read" });
  } catch (err) {
    next(err);
  }
};
