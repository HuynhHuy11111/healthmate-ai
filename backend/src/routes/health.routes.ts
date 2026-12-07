import { Router } from "express";
import mongoose from "mongoose";

const healthRouter = Router();

healthRouter.get("/", (_request, response) => {
  const isDatabaseConnected = mongoose.connection.readyState === 1;

  response.status(isDatabaseConnected ? 200 : 503).json({
    success: isDatabaseConnected,
    message: "HealthMate API is running",
    database: isDatabaseConnected ? "connected" : "disconnected",
  });
});

export default healthRouter;
