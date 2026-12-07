import mongoose from "mongoose";

export const DEFAULT_DATABASE_NAME = "healthmate";

export const getDatabaseName = (): string =>
  process.env.MONGODB_DATABASE_NAME?.trim() || DEFAULT_DATABASE_NAME;

export const connectDatabase = async (uri: string): Promise<void> => {
  const databaseName = getDatabaseName();

  try {
    await mongoose.connect(uri, {
      dbName: databaseName,
    });

    console.log(`MongoDB connected to database: ${databaseName}`);
  } catch {
    // Keep driver details private because they can contain connection metadata.
    console.error("MongoDB connection failed");
    throw new Error("Unable to connect to MongoDB");
  }
};
