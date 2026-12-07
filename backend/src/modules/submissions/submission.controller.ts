import { NextFunction, Request, Response } from "express";
import * as submissionService from "./submission.service";

export const listSubmissions = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const submissions = await submissionService.listSubmissions(
      req.user!,
      req.query as Record<string, unknown>
    );
    res.status(200).json({ submissions });
  } catch (err) {
    next(err);
  }
};

export const getSubmission = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await submissionService.getSubmission(String(req.params.id), req.user!);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const createSubmission = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const submission = await submissionService.createSubmission(req.body, req.user!);
    res.status(201).json({ submission });
  } catch (err) {
    next(err);
  }
};

export const updateResponses = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const submission = await submissionService.updateResponses(
      String(req.params.id),
      req.body,
      req.user!
    );
    res.status(200).json({ submission });
  } catch (err) {
    next(err);
  }
};

export const validateSubmission = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await submissionService.validateSubmission(
      String(req.params.id),
      req.body?.responses,
      req.user!
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const submitSubmission = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await submissionService.submitSubmission(
      String(req.params.id),
      req.body?.responses,
      req.user!
    );
    if (result.incomplete) {
      res.status(400).json({
        error:
          "Submission is incomplete. Please resolve missing or invalid fields before submitting.",
        validationResult: result.validationResult,
        submission: result.submission,
      });
      return;
    }
    res.status(200).json({ submission: result.submission });
  } catch (err) {
    next(err);
  }
};

export const transitionStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const submission = await submissionService.transitionStatus(
      String(req.params.id),
      req.body,
      req.user!
    );
    res.status(200).json({ submission });
  } catch (err) {
    next(err);
  }
};

export const addComment = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const submission = await submissionService.addComment(
      String(req.params.id),
      req.body,
      req.user!
    );
    res.status(201).json({ submission });
  } catch (err) {
    next(err);
  }
};

export const getSubmissionAudit = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const logs = await submissionService.getSubmissionAudit(String(req.params.id), req.user!);
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
};
