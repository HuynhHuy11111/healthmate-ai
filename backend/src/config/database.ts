import mongoose from "mongoose";

const DATABASE_NAME = "healthmate";

export const connectDatabase = async (uri: string): Promise<void> => {
  try {
    await mongoose.connect(uri, {
      dbName: DATABASE_NAME,
    });

    console.log(`MongoDB connected to database: ${DATABASE_NAME}`);
  } catch {
    // Keep driver details private because they can contain connection metadata.
    console.error("MongoDB connection failed");
    throw new Error("Unable to connect to MongoDB");
  }
};
