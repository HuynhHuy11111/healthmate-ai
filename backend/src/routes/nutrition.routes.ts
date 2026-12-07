import { Router } from "express";
import {
  deleteMeal, deleteWater, getDaily, getMeal, patchMeal, postMeal, postWater, putWaterTotal,
} from "../controllers/nutrition.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const nutritionRouter = Router();

nutritionRouter.use(authenticate);
nutritionRouter.get("/daily", getDaily);
nutritionRouter.post("/meals", postMeal);
nutritionRouter.get("/meals/:mealId", getMeal);
nutritionRouter.patch("/meals/:mealId", patchMeal);
nutritionRouter.delete("/meals/:mealId", deleteMeal);
nutritionRouter.post("/water", postWater);
nutritionRouter.put("/water/total", putWaterTotal);
nutritionRouter.delete("/water/:waterId", deleteWater);

export default nutritionRouter;
