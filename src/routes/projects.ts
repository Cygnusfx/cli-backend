import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  createProject,
  getProjectStatus,
  listProjects,
} from "../controllers/projects.controller";
import { rollbackProject } from "../controllers/rollback.controller";
import { deleteProject, stopDeployment } from "../controllers/delete.controller";

const router = Router();

// every route in this file requires a valid JWT —
// authenticate runs first, populates req.user, then the controller runs
router.post("/", authenticate, createProject);
router.get("/", authenticate, listProjects);
router.get("/:id/status", authenticate, getProjectStatus);
router.post("/:id/rollback", authenticate, rollbackProject);
router.post("/:id/stop", authenticate, stopDeployment);
router.delete("/:id", authenticate, deleteProject);

export default router;
