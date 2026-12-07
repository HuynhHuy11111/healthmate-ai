import { type Request, type Response } from "express";
import { z } from "zod";

import {
  EmailAlreadyExistsError,
  getUserById,
  InvalidCredentialsError,
  loginUser,
  registerUser,
  updateUserName,
} from "../services/auth.service.js";
import { assertJwtConfigured, createAccessToken } from "../utils/jwt.js";

const registerSchema = z.object({
  name: z
    .string({ error: "Name must be a string" })
    .trim()
    .min(2, "Name must contain at least 2 characters"),
  email: z
    .string({ error: "Email must be a string" })
    .trim()
    .toLowerCase()
    .email("Email must be a valid email address"),
  password: z
    .string({ error: "Password must be a string" })
    .min(8, "Password must contain at least 8 characters")
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Password must not exceed 72 bytes",
    ),
});

const loginSchema = z.object({
  email: z
    .string({ error: "Email must be a string" })
    .trim()
    .toLowerCase()
    .email("Email must be a valid email address"),
  password: z
    .string({ error: "Password must be a string" })
    .min(1, "Password is required")
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Password must not exceed 72 bytes",
    ),
});

const sendValidationError = (
  response: Response,
  error: z.ZodError,
): void => {
  response.status(400).json({
    success: false,
    message: "Validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
};

export const register = async (request: Request, response: Response): Promise<void> => {
  const validationResult = registerSchema.safeParse(request.body);

  if (!validationResult.success) {
    sendValidationError(response, validationResult.error);
    return;
  }

  try {
    // Validate token configuration before writing a new user to the database.
    assertJwtConfigured();
    const user = await registerUser(validationResult.data);
    const token = createAccessToken(user.id);

    response.status(201).json({
      success: true,
      message: "Registration successful",
      data: {
        user,
        token,
      },
    });
  } catch (error: unknown) {
    if (error instanceof EmailAlreadyExistsError) {
      response.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }

    response.status(500).json({
      success: false,
      message: "Unable to complete registration",
    });
  }
};

export const login = async (request: Request, response: Response): Promise<void> => {
  const validationResult = loginSchema.safeParse(request.body);

  if (!validationResult.success) {
    sendValidationError(response, validationResult.error);
    return;
  }

  try {
    assertJwtConfigured();
    const user = await loginUser(validationResult.data);
    const token = createAccessToken(user.id);

    response.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
        token,
      },
    });
  } catch (error: unknown) {
    if (error instanceof InvalidCredentialsError) {
      response.status(401).json({
        success: false,
        message: error.message,
      });
      return;
    }

    response.status(500).json({
      success: false,
      message: "Unable to complete login",
    });
  }
};

const updateMeSchema = registerSchema.pick({ name: true }).strict();

export const updateMe = async (request: Request, response: Response): Promise<void> => {
  const userId = request.auth?.userId;
  if (!userId) {
    response.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const result = updateMeSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({
      success: false,
      message: "Provide only a name with at least 2 characters",
    });
    return;
  }

  try {
    const user = await updateUserName(userId, result.data.name);
    if (!user) {
      response.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    response.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: { user },
    });
  } catch {
    response.status(500).json({ success: false, message: "Unable to update user profile" });
  }
};

export const getMe = async (request: Request, response: Response): Promise<void> => {
  const userId = request.auth?.userId;

  if (!userId) {
    response.status(401).json({
      success: false,
      message: "Unauthorized",
    });
    return;
  }

  try {
    const user = await getUserById(userId);

    if (!user) {
      response.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    response.status(200).json({
      success: true,
      message: "User profile retrieved successfully",
      data: {
        user,
      },
    });
  } catch {
    response.status(500).json({
      success: false,
      message: "Unable to retrieve user profile",
    });
  }
};
