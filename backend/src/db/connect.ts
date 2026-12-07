import mongoose from "mongoose";
import { env } from "../config/env";

let connectionPromise: Promise<typeof mongoose> | null = null;

/**
 * Connect to MongoDB using MONGODB_URI from environment variables.
 * Reuses active or in-flight connections (safe for serverless environments).
 */
export const connectDB = async (uriOverride?: string): Promise<void> => {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  const uri = uriOverride || env.mongoUri;
  if (!uri) {
    throw new Error("MONGODB_URI is missing in environment variables");
  }

  try {
    if (!connectionPromise) {
      connectionPromise = mongoose.connect(uri);
    }
    await connectionPromise;
  } catch (error) {
    connectionPromise = null;
    console.error("MongoDB connection error:", error);
    throw error;
  }
};
