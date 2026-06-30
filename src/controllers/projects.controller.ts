import { Response, NextFunction } from "express";
import crypto from "crypto";
import { prisma } from "../config/prisma";
import { AuthenticatedRequest, AppError } from "../types";
import { encrypt } from "../utils/crypto";

interface CreateProjectBody {
  name: string;
  repo: string;
  vmIp: string;
  sshPrivateKey: string; // raw key content, CLI reads the file and sends the text
  sshUsername: string;
  port: number;
}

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
  next: NextFunction
) {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401)
    }
 
    const projects = await prisma.project.findMany({
      where: { userId: req.user.userId },
      select: {
        id: true,
        name: true,
        repo: true,
        vmIp: true,
        createdAt: true,
        // deliberately NOT selecting sshPrivateKey or deploySecret —
        // never return these once they've been created
      },
    })
 
    res.json(projects)
  } catch (err) {
    next(err)
  }
}