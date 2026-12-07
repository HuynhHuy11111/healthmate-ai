import { Router } from "express";

import {
  getProfile,
  patchProfile,
  putProfile,
} from "../controllers/healthProfile.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const healthProfileRouter = Router();

healthProfileRouter.get("/", authenticate, getProfile);
healthProfileRouter.put("/", authenticate, putProfile);
healthProfileRouter.patch("/", authenticate, patchProfile);

export default healthProfileRouter;
