import { Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { AuthenticatedRequest, AppError } from "../types";
import { decrypt } from "../utils/crypto";
import { deployToVM } from "../services/ssh.service";
import { broadcast } from "../websocket/logStream";

export async function rollbackProject(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401);
    const { id } = req.params as { id: string };

    const project = await prisma.project.findFirst({
      where: { id, userId: req.user.userId },
    });
    if (!project) throw new AppError("Project not found", 404);

    const successful = await prisma.deployment.findMany({
      where: { projectId: id, status: "SUCCESS" },
      orderBy: { createdAt: "desc" },
      take: 2,
    });

    if (successful.length < 2)
      throw new AppError("No previous deployment to roll back to", 400);

    const previousDeploy = successful[1];

    const deployment = await prisma.deployment.create({
      data: {
        imageTag: previousDeploy.imageTag,
        status: "PENDING",
        projectId: id,
      },
    });

    res.status(202).json({
      deploymentId: deployment.id,
      imageTag: previousDeploy.imageTag,
      message: "Rollback started",
    });

    runRollback(project, deployment.id, previousDeploy.imageTag);
  } catch (err) {
    next(err);
  }
}

async function runRollback(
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
    console.log(`[rollback ${deploymentId}] ${line}`);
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
