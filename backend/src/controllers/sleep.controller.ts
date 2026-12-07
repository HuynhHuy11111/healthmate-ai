import type { Request, Response } from "express";
import { z } from "zod";
import * as sleep from "../services/sleep.service.js";
import { createSleepSchema, patchSleepSchema } from "./sleep.validation.js";

const fail = (res: Response, status: number, message: string) =>
  res.status(status).json({ success: false, message });
const success = (res: Response, data: object, status = 200) =>
  res.status(status).json({ success: true, message: "Sleep request completed", data });

const handler = <S extends z.ZodType>(schema: S,
  run: (owner: string, input: z.output<S>, res: Response) => Promise<unknown>,
) => async (req: Request, res: Response): Promise<void> => {
  const owner = req.auth?.userId;
  if (!owner) { fail(res, 401, "Unauthorized"); return; }
  const parsed = schema.safeParse({ query: req.query, params: req.params, body: req.body });
  if (!parsed.success) { fail(res, 400, "Invalid sleep request"); return; }
  try { await run(owner, parsed.data, res); }
  catch { fail(res, 500, "Unable to process sleep request"); }
};

const emptyQuery = z.strictObject({});
const emptyBody = z.strictObject({}).optional();
const byDate = z.object({ query: z.strictObject({ date: z.iso.date() }), body: emptyBody });
const byId = z.object({ query: emptyQuery, params: z.strictObject({ recordId: z.string().regex(/^[a-f0-9]{24}$/i) }), body: emptyBody });

export const getDaily = handler(byDate, async (owner, { query }, res) =>
  success(res, await sleep.getDailySleep(owner, query.date)));
export const getWeekly = handler(byDate, async (owner, { query }, res) =>
  success(res, await sleep.getWeeklySleep(owner, query.date)));
export const getRecord = handler(byId, async (owner, { params }, res) => {
  const record = await sleep.getSleep(owner, params.recordId);
  return record ? success(res, { record }) : fail(res, 404, "Sleep record not found");
});
export const postRecord = handler(z.object({ query: emptyQuery, body: createSleepSchema }), async (owner, { body }, res) => {
  const result = await sleep.createSleep(owner, body);
  if (result.kind === "conflict") return fail(res, 409, "Sleep request ID is already in use");
  if (result.kind === "invalid") return fail(res, 400, "Invalid sleep interval");
  return success(res, { record: result.record }, result.kind === "created" ? 201 : 200);
});
export const patchRecord = handler(byId.extend({ body: patchSleepSchema }), async (owner, { body, params }, res) => {
  const result = await sleep.updateSleep(owner, params.recordId, body);
  if (result.kind === "missing") return fail(res, 404, "Sleep record not found");
  if (result.kind === "invalid") return fail(res, 400, "Invalid sleep interval");
  if (result.kind === "conflict") return fail(res, 409, "Sleep record changed concurrently");
  return success(res, { record: result.record });
});
export const deleteRecord = handler(byId, async (owner, { params }, res) =>
  await sleep.deleteSleep(owner, params.recordId)
    ? success(res, { id: params.recordId }) : fail(res, 404, "Sleep record not found"));
