import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  handleWebhook,
  getDeploymentHistory,
} from "../controllers/deploy.controller";

const router = Router();

// NO authenticate middleware here — GitHub Actions calls this,
// not a logged-in human. deploySecret inside the controller is
// what protects this route instead.
router.post("/webhook/:projectId", handleWebhook);

// this one IS protected — only the project owner should see deploy history
router.get("/:id/history", authenticate, getDeploymentHistory);

export default router;
