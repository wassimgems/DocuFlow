import { Request, Response } from "express";
import app from "../src/app";
import { connectDB } from "../src/db/connect";

export default async function handler(req: Request, res: Response) {
  if (req.method !== "OPTIONS" && req.url !== "/health") {
    try {
      await connectDB();
    } catch (err) {
      const origin = req.headers.origin;
      if (origin) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
      }
      const message =
        err instanceof Error ? err.message : "Database connection failed";
      res.status(500).json({ error: message });
      return;
    }
  }
  return app(req, res);
}
