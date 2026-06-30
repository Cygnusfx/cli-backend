import { Router, Request, Response } from "express";

const router = Router();

// GET /health
// First thing to test after npm run dev — should return { ok: true }
router.get("/", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()) + "s",
  });
});

export default router;
