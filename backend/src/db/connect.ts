import mongoose from "mongoose";
import { env } from "../config/env";

/**
 * Connect to MongoDB using MONGODB_URI from environment variables.
 */
export const connectDB = async (uriOverride?: string): Promise<void> => {
  const uri = uriOverride || env.mongoUri;

  if (!uri) {
    throw new Error("MONGODB_URI is missing in environment variables");
  }

  try {
    await mongoose.connect(uri);
    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection error:", error);
    process.exit(1);
  }
};
