import { Router } from "express";
import { verifyAndLogin } from "../controllers/github.controller";

const router = Router();

// no authenticate middleware here — this route is what CREATES the auth
router.post("/verify", verifyAndLogin);

export default router;
