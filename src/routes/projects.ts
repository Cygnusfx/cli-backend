import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  createProject,
  getProjectStatus,
  listProjects,
} from "../controllers/projects.controller";
import { rollbackProject } from "../controllers/rollback.controller";

const router = Router();

// every route in this file requires a valid JWT —
// authenticate runs first, populates req.user, then the controller runs
router.post("/", authenticate, createProject);
router.get("/", authenticate, listProjects);
router.get("/:id/status", authenticate, getProjectStatus);
router.post("/:id/rollback", authenticate, rollbackProject);

export default router;
