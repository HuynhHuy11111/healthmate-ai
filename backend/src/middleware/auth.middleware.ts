import { type NextFunction, type Request, type Response } from "express";

import UserModel from "../models/User.js";
import { verifyAccessToken } from "../utils/jwt.js";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
      };
    }
  }
}

const logAuthFailure = (reason: string): void => {
  if (process.env.NODE_ENV === "development") {
    console.info("[authenticate] Rejected request", { reason });
  }
};

const sendUnauthorized = (response: Response): void => {
  response.status(401).json({
    success: false,
    message: "Unauthorized",
  });
};

export const authenticate = async (
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> => {
  const authorization = request.header("authorization");

  if (!authorization) {
    logAuthFailure("missing_header");
    sendUnauthorized(response);
    return;
  }

  const [scheme, token, extraPart] = authorization.trim().split(/\s+/);

  if (scheme?.toLowerCase() !== "bearer" || !token || extraPart) {
    logAuthFailure("invalid_bearer_format");
    sendUnauthorized(response);
    return;
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token);
  } catch (error: unknown) {
    const reason = error instanceof Error
      ? error.name === "TokenExpiredError" ? "expired"
        : error.message === "invalid signature" ? "invalid_signature"
        : error.message === "Invalid token payload" ? "missing_subject"
        : "verification_failed"
      : "verification_failed";
    logAuthFailure(reason);
    sendUnauthorized(response);
    return;
  }

  try {
    const userExists = await UserModel.exists({ _id: userId });

    if (!userExists) {
      logAuthFailure("unknown_subject");
      sendUnauthorized(response);
      return;
    }

    request.auth = { userId };
    next();
  } catch {
    logAuthFailure("account_lookup_failed");
    sendUnauthorized(response);
  }
};
