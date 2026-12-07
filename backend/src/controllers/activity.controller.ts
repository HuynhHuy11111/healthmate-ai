import type { Request, Response } from "express";
import { z } from "zod";
import * as activity from "../services/activity.service.js";
import {
  activityDateQuery, activityEmptyBody, activityEmptyQuery, activityLocalDate,
  activityRecordParams, activityStepsSchema, createActivitySchema, patchActivitySchema,
} from "./activity.validation.js";

const success = (res: Response, message: string, data: object, status = 200): void => {
  res.status(status).json({ success: true, message, data });
};

const failure = (res: Response, status: number, message: string): void => {
  res.status(status).json({ success: false, message });
};

const handler = <Schema extends z.ZodType>(
  schema: Schema,
  action: (userId: string, input: z.output<Schema>, response: Response) => Promise<void>,
) => async (req: Request, res: Response): Promise<void> => {
  const userId = req.auth?.userId;
  if (!userId) return failure(res, 401, "Unauthorized");
  const result = schema.safeParse({ query: req.query, params: req.params, body: req.body });
  if (!result.success) {
    res.status(400).json({
      success: false, message: "Validation failed",
      errors: result.error.issues.map(({ path, message }) => ({ field: path.join("."), message })),
    });
    return;
  }
  try {
    await action(userId, result.data, res);
  } catch {
    failure(res, 500, "Unable to process activity request");
  }
};

const dateRequest = z.object({ query: activityDateQuery, body: activityEmptyBody });
const recordRequest = z.object({ query: activityEmptyQuery, params: activityRecordParams, body: activityEmptyBody });

export const getDaily = handler(dateRequest, async (userId, { query }, res) => {
  success(res, "Daily activity retrieved successfully", await activity.getDailyActivity(userId, query.date));
});

export const getWeekly = handler(dateRequest, async (userId, { query }, res) => {
  success(res, "Weekly activity retrieved successfully", { days: await activity.getWeeklyActivity(userId, query.date) });
});

export const postRecord = handler(
  z.object({ query: activityEmptyQuery, body: createActivitySchema }),
  async (userId, { body }, res) => {
    const result = await activity.createActivity(userId, body);
    if (result.kind === "conflict") return failure(res, 409, "Activity request ID is already in use");
    const created = result.kind === "created";
    success(res, created ? "Activity created successfully" : "Activity already recorded",
      { record: result.record }, created ? 201 : 200);
  },
);

export const getRecord = handler(recordRequest, async (userId, { params }, res) => {
  const record = await activity.getActivity(userId, params.recordId);
  if (!record) return failure(res, 404, "Activity not found");
  success(res, "Activity retrieved successfully", { record });
});

export const patchRecord = handler(recordRequest.extend({ body: patchActivitySchema }),
  async (userId, { params, body }, res) => {
    const record = await activity.updateActivity(userId, params.recordId, body);
    if (!record) return failure(res, 404, "Activity not found");
    success(res, "Activity updated successfully", { record });
  },
);

export const deleteRecord = handler(recordRequest, async (userId, { params }, res) => {
  if (!(await activity.deleteActivity(userId, params.recordId))) return failure(res, 404, "Activity not found");
  success(res, "Activity deleted successfully", { id: params.recordId });
});

export const putSteps = handler(
  z.object({ query: activityEmptyQuery, body: activityStepsSchema }),
  async (userId, { body }, res) => {
    if (activityLocalDate(body.observedAt, body.timeZone) !== body.localDate) {
      return failure(res, 400, "Observation timestamp does not match the local date");
    }
    const result = await activity.upsertDailySteps(userId, body);
    success(res, result.applied ? "Daily steps saved successfully" : "Current daily steps retained", result);
  },
);
