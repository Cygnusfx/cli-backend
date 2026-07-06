import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage, Server } from "http";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

// Map of projectId → set of connected CLI clients
// when deploy runs and calls broadcast(), it looks up
// the set for that projectId and sends to all of them
const clients = new Map<string, Set<WebSocket>>();

export function addClient(projectId: string, ws: WebSocket) {
  if (!clients.has(projectId)) clients.set(projectId, new Set());
  clients.get(projectId)!.add(ws);
}

export function removeClient(projectId: string, ws: WebSocket) {
  clients.get(projectId)?.delete(ws);
}

// called from deploy.controller.ts and rollback.controller.ts
// sends a log line to every CLI client watching this project
export function broadcast(projectId: string, line: string) {
  const projectClients = clients.get(projectId);
  if (!projectClients) return;

  for (const client of projectClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(line);
    }
  }
}

// attaches a WebSocket server to the existing HTTP server
// so both HTTP and WS run on the same port
export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: "/logs" });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const projectId = url.searchParams.get("projectId");
    const token = url.searchParams.get("token");

    // verify JWT — WS connections can't use Authorization headers
    // the same way HTTP can, so token comes as a query param instead
    if (!token || !projectId) {
      ws.close(1008, "Missing token or projectId");
      return;
    }

    try {
      jwt.verify(token, env.JWT_SECRET);
    } catch {
      ws.close(1008, "Invalid token");
      return;
    }

    // register this client
    addClient(projectId, ws);
    ws.send(`Connected — watching logs for project ${projectId}`);

    ws.on("close", () => {
      removeClient(projectId, ws);
    });

    ws.on("error", () => {
      removeClient(projectId, ws);
    });
  });

  console.log("  ✓ WebSocket server ready at ws://localhost/logs");
  return wss;
}
