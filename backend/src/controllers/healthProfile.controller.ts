import { type Request, type Response } from "express";
import { z } from "zod";

import {
  ACTIVITY_LEVELS,
  GENDERS,
  HEALTH_GOALS,
} from "../models/HealthProfile.js";
import {
  createOrUpdateHealthProfile,
  getHealthProfile,
  HealthProfileAlreadyExistsError,
  updateHealthProfile,
} from "../services/healthProfile.service.js";

const healthProfileFields = {
  age: z.number({ error: "Age must be a number" }).int("Age must be an integer").min(10, "Age must be at least 10").max(120, "Age must not exceed 120"),
  gender: z.enum(GENDERS, { error: "Gender is invalid" }),
  heightCm: z.number({ error: "Height must be a number" }).min(100, "Height must be at least 100 cm").max(250, "Height must not exceed 250 cm"),
  weightKg: z.number({ error: "Weight must be a number" }).min(30, "Weight must be at least 30 kg").max(300, "Weight must not exceed 300 kg"),
  targetWeightKg: z.number({ error: "Target weight must be a number" }).min(30, "Target weight must be at least 30 kg").max(300, "Target weight must not exceed 300 kg"),
  activityLevel: z.enum(ACTIVITY_LEVELS, { error: "Activity level is invalid" }),
  healthGoal: z.enum(HEALTH_GOALS, { error: "Health goal is invalid" }),
  dailyWaterTargetMl: z.number({ error: "Daily water target must be a number" }).int("Daily water target must be an integer").min(500, "Daily water target must be at least 500 ml").max(10_000, "Daily water target must not exceed 10000 ml"),
  dailyStepTarget: z.number({ error: "Daily step target must be a number" }).int("Daily step target must be an integer").min(1_000, "Daily step target must be at least 1000").max(100_000, "Daily step target must not exceed 100000"),
};

const putHealthProfileSchema = z.object(healthProfileFields).strict();
const patchHealthProfileSchema = putHealthProfileSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, {
    message: "At least one health profile field is required",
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

const getAuthenticatedUserId = (
  request: Request,
  response: Response,
): string | null => {
  const userId = request.auth?.userId;
  if (!userId) {
    response.status(401).json({ success: false, message: "Unauthorized" });
    return null;
  }
  return userId;
};

export const getProfile = async (
  request: Request,
  response: Response,
): Promise<void> => {
  const userId = getAuthenticatedUserId(request, response);
  if (!userId) return;

  try {
    const profile = await getHealthProfile(userId);
    response.status(200).json({
      success: true,
      message: profile
        ? "Health profile retrieved successfully"
        : "Health profile has not been created",
      data: { profile },
    });
  } catch {
    response.status(500).json({
      success: false,
      message: "Unable to retrieve health profile",
    });
  }
};

export const putProfile = async (
  request: Request,
  response: Response,
): Promise<void> => {
  const userId = getAuthenticatedUserId(request, response);
  if (!userId) return;

  const validationResult = putHealthProfileSchema.safeParse(request.body);
  if (!validationResult.success) {
    sendValidationError(response, validationResult.error);
    return;
  }

  try {
    const profile = await createOrUpdateHealthProfile(
      userId,
      validationResult.data,
    );
    response.status(200).json({
      success: true,
      message: "Health profile saved successfully",
      data: { profile },
    });
  } catch (error: unknown) {
    if (error instanceof HealthProfileAlreadyExistsError) {
      response.status(409).json({ success: false, message: error.message });
      return;
    }
    response.status(500).json({
      success: false,
      message: "Unable to save health profile",
    });
  }
};

export const patchProfile = async (
  request: Request,
  response: Response,
): Promise<void> => {
  const userId = getAuthenticatedUserId(request, response);
  if (!userId) return;

  const validationResult = patchHealthProfileSchema.safeParse(request.body);
  if (!validationResult.success) {
    sendValidationError(response, validationResult.error);
    return;
  }

  try {
    const profile = await updateHealthProfile(userId, validationResult.data);
    if (!profile) {
      response.status(404).json({
        success: false,
        message: "Health profile not found",
      });
      return;
    }
    response.status(200).json({
      success: true,
      message: "Health profile updated successfully",
      data: { profile },
    });
  } catch {
    response.status(500).json({
      success: false,
      message: "Unable to update health profile",
    });
  }
};
