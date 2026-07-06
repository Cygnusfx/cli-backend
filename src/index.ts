import http from "http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { setupWebSocket } from "./websocket/logStream";

import healthRouter from "./routes/health";
import authRouter from "./routes/auth";
import projectsRouter from "./routes/projects";
import deployRouter from "./routes/deploy";

const app = express();

app.use(helmet());
app.use(cors());
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: { error: "Too many requests" },
  }),
);
app.use(express.json());

app.use("/health", healthRouter);
app.use("/auth", authRouter);
app.use("/projects", projectsRouter);
app.use("/projects", deployRouter);

app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
app.use(errorHandler);

// create an HTTP server from the Express app
// we need this so we can attach the WebSocket server
// to the same port — app.listen() doesn't give us the raw server
const server = http.createServer(app);

// attach WebSocket server to the same HTTP server
// this allows both HTTP and WS to run on the same port
setupWebSocket(server);

server.listen(env.PORT, () => {
  console.log(`
  ✓ autodeploy backend running
  ✓ http://localhost:${env.PORT}
  ✓ ws://localhost:${env.PORT}/logs
  ✓ environment: ${env.NODE_ENV}
  `);
});

export default app;
