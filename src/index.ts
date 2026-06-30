import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import healthRouter from "./routes/health";
import authRouter from "./routes/auth";
import projectsRouter from "./routes/projects";
import deployRouter from "./routes/deploy";

const app = express();

// ─── Security middleware ──────────────────────────────────────────────────────

// Sets safe HTTP headers (hides that you're using Express, etc.)
app.use(helmet());

// Allows your CLI (running on any machine) to call this server
app.use(cors());

// Rate limit — max 100 requests per 15 minutes per IP
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: { error: "Too many requests, slow down" },
  }),
);

// Parse incoming JSON bodies (req.body will be available in controllers)
app.use(express.json());

// ─── Routes ──────────────────────────────────────────────────────────────────

// Each route file handles a group of related endpoints
// You'll add more here as you build: auth, projects, deploy
app.use("/health", healthRouter);
app.use("/auth", authRouter);
app.use("/projects", projectsRouter);
app.use("/projects", deployRouter);

// 404 handler — anything not matched above
app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Error handler — must be last, catches errors thrown in any route/controller
app.use(errorHandler);

// ─── Start ───────────────────────────────────────────────────────────────────

app.listen(env.PORT, () => {
  console.log(`
  ✓ autodeploy backend running
  ✓ http://localhost:${env.PORT}
  ✓ health check: http://localhost:${env.PORT}/health
  ✓ environment: ${env.NODE_ENV}
  `);
});

export default app;
