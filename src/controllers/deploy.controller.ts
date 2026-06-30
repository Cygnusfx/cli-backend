import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { AppError } from "../types";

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
    // triggerDeploy(project, deployment, image)
  } catch (err) {
    next(err);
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
