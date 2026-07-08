import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { AppError } from "../types";
import { decrypt } from "../utils/crypto";
import { deployToVM } from "../services/ssh.service";
import { broadcast } from "../websocket/logStream";

interface WebhookPayload {
  image: string; // e.g. "ghcr.io/yourname/app:abc123"
}

// POST /webhook/:projectId
// Called by GitHub Actions after it builds and pushes a new image.
// NOT protected by JWT — protected by deploySecret instead, since
// there's no logged-in human making this request.
export async function handleWebhook(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { projectId } = req.params as { projectId: string };
    const { image } = req.body as WebhookPayload;

    if (!image) {
      throw new AppError("image is required", 400);
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      throw new AppError("Project not found", 404);
    }

    // verify the secret sent by GitHub Actions matches what we generated
    // at init time — this is the ONLY thing protecting this endpoint
    const authHeader = req.headers.authorization;
    const incomingSecret = authHeader?.replace("Bearer ", "");

    if (incomingSecret !== project.deploySecret) {
      throw new AppError("Invalid deploy secret", 401);
    }

    // create the deployment record immediately, before doing any SSH work —
    // this way even if SSH fails, we have a record that an attempt happened
    const deployment = await prisma.deployment.create({
      data: {
        imageTag: image,
        status: "PENDING",
        projectId: project.id,
      },
    });

    // respond to GitHub Actions right away — don't make it wait for SSH
    // to finish, that could take 30+ seconds and GitHub Actions might time out
    res.status(202).json({
      deploymentId: deployment.id,
      status: "PENDING",
      message: "Deployment queued",
    });

    // TODO next step: actually SSH into the VM and run docker pull/restart
    // this will happen asynchronously, after the response above is already sent
    runDeployment(project, deployment.id, image);
    // console.log(
    //   `[deploy ${deployment.id}] queued for project ${project.name} (${project.id})`,
    // );
  } catch (err) {
    next(err);
  }
}

// Runs the actual SSH deploy, updates the Deployment record when done.
// Called without awaiting from handleWebhook — the HTTP response has
// already gone out by the time this finishes.
async function runDeployment(
  project: {
    id: string;
    vmIp: string;
    sshUsername: string;
    sshPrivateKey: string;
    port: number;
    name: string;
    isPrivate: boolean;
    ghcrToken: string | null;
    ghcrUsername: string | null;
  },
  deploymentId: string,
  imageTag: string,
) {
  const logLines: string[] = [];

  const onLine = (line: string) => {
    logLines.push(line);
    console.log(`[deploy ${deploymentId}] ${line}`);
    // broadcast to any CLI clients watching this project via WebSocket
    broadcast(project.id, line);
  };

  try {
    await prisma.deployment.update({
      where: { id: deploymentId },
      data: { status: "RUNNING" },
    });
    broadcast(project.id, "DEPLOY_STARTED");

    await deployToVM({
      vmIp: project.vmIp,
      sshUsername: project.sshUsername,
      sshPrivateKey: decrypt(project.sshPrivateKey).replace(/\\n/g, "\n"),
      imageTag,
      port: project.port,
      containerName: project.name,
      isPrivate: project.isPrivate,
      ghcrUsername: project.ghcrUsername,
      ghcrToken: project.ghcrToken ? decrypt(project.ghcrToken) : null,
      onLine,
    });

    await prisma.deployment.update({
      where: { id: deploymentId },
      data: {
        status: "SUCCESS",
        logs: logLines.join("\n"),
        finishedAt: new Date(),
      },
    });
    // signal to CLI that stream is done
    broadcast(project.id, "DEPLOY_COMPLETE");
  } catch (err) {
    logLines.push(`FAILED: ${(err as Error).message}`);
    await prisma.deployment.update({
      where: { id: deploymentId },
      data: {
        status: "FAILED",
        logs: logLines.join("\n"),
        finishedAt: new Date(),
      },
    });
    broadcast(project.id, "DEPLOY_FAILED");
  }
}

// GET /projects/:id/history
// Lists all past deployments for a project
export async function getDeploymentHistory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = req.params as { id: string };

    const deployments = await prisma.deployment.findMany({
      where: { projectId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    res.json(deployments);
  } catch (err) {
    next(err);
  }
}
