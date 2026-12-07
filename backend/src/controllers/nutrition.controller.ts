import type { Request, Response } from "express";
import { z } from "zod";
import * as nutrition from "../services/nutrition.service.js";
import {
  createMealSchema, createWaterSchema, dailyQuerySchema, emptyBodySchema, emptyQuerySchema,
  mealParamsSchema, patchMealSchema, updateWaterTotalSchema, waterParamsSchema,
} from "./nutrition.validation.js";

const sendSuccess = (response: Response, message: string, data: object, status = 200) => {
  response.status(status).json({ success: true, message, data });
};

const sendError = (response: Response, status: number, message: string) => {
  response.status(status).json({ success: false, message });
};

const authenticatedHandler = <Schema extends z.ZodType>(
  schema: Schema,
  handle: (userId: string, input: z.output<Schema>, response: Response) => Promise<void>,
) => async (request: Request, response: Response): Promise<void> => {
  const userId = request.auth?.userId;
  if (!userId) {
    sendError(response, 401, "Unauthorized");
    return;
  }

  const result = schema.safeParse({
    query: request.query,
    params: request.params,
    body: request.body,
  });
  if (!result.success) {
    response.status(400).json({
      success: false,
      message: "Validation failed",
      errors: result.error.issues.map(({ path, message }) => ({
        field: path.join("."),
        message,
      })),
    });
    return;
  }

  try {
    await handle(userId, result.data, response);
  } catch {
    sendError(response, 500, "Unable to process nutrition request");
  }
};

export const getDaily = authenticatedHandler(
  z.object({ query: dailyQuerySchema, body: emptyBodySchema }),
  async (userId, { query }, response) => {
    sendSuccess(response, "Daily nutrition retrieved successfully",
      await nutrition.getDailyNutrition(userId, query.date));
  },
);

export const postMeal = authenticatedHandler(
  z.object({ query: emptyQuerySchema, body: createMealSchema }),
  async (userId, { body }, response) => {
    const result = await nutrition.createMeal(userId, body);
    if (result.kind === "conflict") return sendError(response, 409, "Meal request ID is already in use");
    const created = result.kind === "created";
    sendSuccess(response, created ? "Meal created successfully" : "Meal already recorded",
      { meal: result.meal }, created ? 201 : 200);
  },
);

export const getMeal = authenticatedHandler(
  z.object({ query: emptyQuerySchema, params: mealParamsSchema, body: emptyBodySchema }),
  async (userId, { params }, response) => {
    const meal = await nutrition.getMeal(userId, params.mealId);
    if (!meal) return sendError(response, 404, "Meal not found");
    sendSuccess(response, "Meal retrieved successfully", { meal });
  },
);

export const patchMeal = authenticatedHandler(
  z.object({ query: emptyQuerySchema, params: mealParamsSchema, body: patchMealSchema }),
  async (userId, { params, body }, response) => {
    const meal = await nutrition.updateMeal(userId, params.mealId, body);
    if (!meal) return sendError(response, 404, "Meal not found");
    sendSuccess(response, "Meal updated successfully", { meal });
  },
);

export const deleteMeal = authenticatedHandler(
  z.object({ query: emptyQuerySchema, params: mealParamsSchema, body: emptyBodySchema }),
  async (userId, { params }, response) => {
    if (!(await nutrition.deleteMeal(userId, params.mealId))) {
      return sendError(response, 404, "Meal not found");
    }
    sendSuccess(response, "Meal deleted successfully", { id: params.mealId });
  },
);

export const postWater = authenticatedHandler(
  z.object({ query: emptyQuerySchema, body: createWaterSchema }),
  async (userId, { body }, response) => {
    const result = await nutrition.createWaterLog(userId, body);
    if (result.kind === "conflict") {
      return sendError(response, 409, "Water request ID is already in use");
    }
    if (result.kind === "replayed") {
      sendSuccess(response, "Water log already recorded", { waterLog: result.waterLog });
      return;
    }
    sendSuccess(response, "Water log created successfully", { waterLog: result.waterLog }, 201);
  },
);

export const deleteWater = authenticatedHandler(
  z.object({ query: emptyQuerySchema, params: waterParamsSchema, body: emptyBodySchema }),
  async (userId, { params }, response) => {
    if (!(await nutrition.deleteWaterLog(userId, params.waterId))) {
      return sendError(response, 404, "Water log not found");
    }
    sendSuccess(response, "Water log deleted successfully", { id: params.waterId });
  },
);

export const putWaterTotal = authenticatedHandler(
  z.object({ query: emptyQuerySchema, body: updateWaterTotalSchema }),
  async (userId, { body }, response) => {
    const result = await nutrition.updateWaterTotal(userId, body);
    if (result === "conflict") return sendError(response, 409, "Water logs changed; reload before saving");
    if (result === "invalid_date") return sendError(response, 400, "Timestamp does not match the selected date");
    if (result === "invalid_target") return sendError(response, 400, "Water total exceeds the health profile target");
    sendSuccess(response, "Daily water total saved", { date: body.date, waterConsumedMl: body.waterConsumedMl });
  },
);

