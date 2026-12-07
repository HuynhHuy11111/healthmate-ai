import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";

import authRouter from "./routes/auth.routes.js";
import healthRouter from "./routes/health.routes.js";
import healthProfileRouter from "./routes/healthProfile.routes.js";
import nutritionRouter from "./routes/nutrition.routes.js";
import activityRouter from "./routes/activity.routes.js";
import sleepRouter from "./routes/sleep.routes.js";
import chatRouter from "./routes/chat.routes.js";

export function createApp(configuredChatRouter = chatRouter) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use("/api/chat", configuredChatRouter);
  app.use(express.json());

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/health-profile", healthProfileRouter);
  app.use("/api/nutrition", nutritionRouter);
  app.use("/api/activity", activityRouter);
  app.use("/api/sleep", sleepRouter);

  app.use((request: Request, response: Response) => {
    response.status(404).json({
      success: false,
      message: `Route not found: ${request.method} ${request.originalUrl}`,
    });
  });

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    console.error(error instanceof Error ? error.message : "Unknown server error");
    response.status(500).json({ success: false, message: "Internal server error" });
  });
  return app;
}

export default createApp();
