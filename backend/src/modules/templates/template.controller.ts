import { NextFunction, Request, Response } from "express";
import * as templateService from "./template.service";

export const listTemplates = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const templates = await templateService.listTemplates(req.user!.role, req.query);
    res.status(200).json({ templates });
  } catch (err) {
    next(err);
  }
};

export const extractDraft = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    let draftText = typeof req.body.draftText === "string" ? req.body.draftText : "";
    if (req.file && req.file.buffer) {
      draftText = req.file.buffer.toString("utf-8");
    }

    const extraction = await templateService.extractDraft({
      draftText,
      title: typeof req.body.title === "string" ? req.body.title : undefined,
      category: typeof req.body.category === "string" ? req.body.category : undefined,
    });
    res.status(200).json(extraction);
  } catch (err) {
    next(err);
  }
};

export const getTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const template = await templateService.getTemplateById(String(req.params.id), req.user!.role);
    res.status(200).json({ template });
  } catch (err) {
    next(err);
  }
};

export const createTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const template = await templateService.createTemplate(req.body, req.user!);
    res.status(201).json({ template });
  } catch (err) {
    next(err);
  }
};

export const updateTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const template = await templateService.updateTemplate(
      String(req.params.id),
      req.body,
      req.user!
    );
    res.status(200).json({ template });
  } catch (err) {
    next(err);
  }
};

export const summarizeTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await templateService.summarizeTemplate(String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const publishTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const template = await templateService.publishTemplate(String(req.params.id), req.user!);
    res.status(200).json({ template });
  } catch (err) {
    next(err);
  }
};

export const archiveTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const template = await templateService.archiveTemplate(String(req.params.id), req.user!);
    res.status(200).json({ template });
  } catch (err) {
    next(err);
  }
};
