import { Router } from "express";
import { deleteRecord, getDaily, getRecord, getWeekly, patchRecord, postRecord, putSteps } from "../controllers/activity.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();
router.use(authenticate);
router.get("/daily", getDaily);
router.get("/weekly", getWeekly);
router.post("/records", postRecord);
router.get("/records/:recordId", getRecord);
router.patch("/records/:recordId", patchRecord);
router.delete("/records/:recordId", deleteRecord);
router.put("/steps", putSteps);

export default router;
