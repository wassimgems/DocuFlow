import { NextFunction, Request, Response } from "express";
import * as dashboardService from "./dashboard.service";

export const getMetrics = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const metrics = await dashboardService.getDashboardMetrics(req.user!);
    res.status(200).json(metrics);
  } catch (err) {
    next(err);
  }
};
