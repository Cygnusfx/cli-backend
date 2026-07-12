import { Response, NextFunction } from "express";
import crypto from "crypto";
import { prisma } from "../config/prisma";
import { AuthenticatedRequest, AppError } from "../types";
import { decrypt, encrypt } from "../utils/crypto";
import { checkContainerHealth } from "../services/ssh.service";

interface CreateProjectBody {
  name: string;
  repo: string;
  vmIp: string;
  sshPrivateKey: string; // raw key content, CLI reads the file and sends the text
  sshUsername: string;
  port: number;
  isPrivate?: boolean;
  ghcrToken?: string;
  ghcrUsername?: string;
}
const FREE_TIER_LIMIT = 3;
// POST /projects
// Requires auth — req.user is populated by the authenticate middleware
export async function createProject(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const body = req.body as CreateProjectBody;
    if (
      !body.name ||
      !body.repo ||
      !body.vmIp ||
      !body.sshPrivateKey ||
      !body.port
    ) {
      throw new AppError(
        "name, repo, vmIp, sshPrivateKey, and port are all required",
        400,
      );
    }

    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const existingCount = await prisma.project.count({
      where: { userId: req.user.userId },
    });
    if (existingCount >= FREE_TIER_LIMIT) {
      throw new AppError(
        `Free tier limit reached (${FREE_TIER_LIMIT} projects max).`,
        403,
      );
    }

    const deploySecret = crypto.randomBytes(32).toString("hex");

    const project = await prisma.project.create({
      data: {
        name: body.name,
        repo: body.repo,
        vmIp: body.vmIp,
        sshPrivateKey: encrypt(body.sshPrivateKey), // never store raw
        sshUsername: body.sshUsername,
        deploySecret,
        port: body.port,
        userId: req.user.userId,
        isPrivate: body.isPrivate || false,
        ghcrToken: body.ghcrToken ? encrypt(body.ghcrToken) : null,
        ghcrUsername: body.ghcrUsername || null,
      },
    });

    res.status(201).json({
      projectId: project.id,
      deploySecret: project.deploySecret,
    });
  } catch (err) {
    next(err);
  }
}

// GET /projects
// Lists all projects belonging to the logged-in user
export async function listProjects(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const projects = await prisma.project.findMany({
      where: { userId: req.user.userId },
      select: {
        id: true,
        name: true,
        repo: true,
        deploySecret: true,
        isPrivate: true,
        // vmIp: true,
        // createdAt: true,
        // deliberately NOT selecting sshPrivateKey or deploySecret —
        // never return these once they've been created
      },
    });

    const projectsWithIds = projects.map((project) => ({
      projectId: project.id,
      name: project.name,
      repo: project.repo,
      deploySecret: project.deploySecret,
      isPrivate: project.isPrivate,
    }));

    res.json(projectsWithIds);
  } catch (err) {
    next(err);
  }
}

export async function getProjectStatus(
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

    const lastDeployment = await prisma.deployment.findFirst({
      where: { projectId: id },
      orderBy: { createdAt: "desc" },
    });

    let containerRunning = false;
    let containerOutput = "";
    try {
      const health = await checkContainerHealth({
        vmIp: project.vmIp,
        sshUsername: project.sshUsername,
        sshPrivateKey: decrypt(project.sshPrivateKey).replace(/\\n/g, "\n"),
        containerName: project.name,
      });
      containerRunning = health.running;
      containerOutput = health.output;
    } catch {
      containerOutput = "Could not reach VM";
    }

    res.json({
      name: project.name,
      running: containerRunning,
      vmStatus: containerOutput,
      imageTag: lastDeployment?.imageTag ?? null,
      lastDeploy: lastDeployment?.createdAt ?? null,
      status: lastDeployment?.status ?? "NEVER_DEPLOYED",
    });
  } catch (err) {
    next(err);
  }
}
