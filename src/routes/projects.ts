import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  createProject,
  listProjects,
} from "../controllers/projects.controller";

const router = Router();

// every route in this file requires a valid JWT —
// authenticate runs first, populates req.user, then the controller runs
router.post("/", authenticate, createProject);
router.get("/", authenticate, listProjects);

export default router;
