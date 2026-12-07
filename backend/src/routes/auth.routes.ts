import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { getMe, login, register, updateMe } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const authRouter = Router();

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1_000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_request, response) => {
    response.status(429).json({
      success: false,
      message: "Too many registration attempts. Please try again later",
    });
  },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_request, response) => {
    response.status(429).json({
      success: false,
      message: "Too many login attempts. Please try again later",
    });
  },
});

authRouter.post("/register", registrationLimiter, register);
authRouter.post("/login", loginLimiter, login);
authRouter.get("/me", authenticate, getMe);
authRouter.patch("/me", authenticate, updateMe);

export default authRouter;
