import { Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { AuthenticatedRequest, AppError } from "../types";
import { decrypt } from "../utils/crypto";
import { stopContainer } from "../services/ssh.service";

// DELETE /projects/:id
// stops the container, deletes all deployments, deletes the project
export async function deleteProject(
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

    // step 1 — stop the container on the VM first
    // if SSH fails we still continue with DB deletion
    // (VM might be unreachable, we don't want to block deletion)
    try {
      await stopContainer({
        vmIp: project.vmIp,
        sshUsername: project.sshUsername,
        sshPrivateKey: decrypt(project.sshPrivateKey).replace(/\\n/g, "\n"),
        containerName: project.name,
      });
    } catch {
      // log but don't block — VM might be gone already
      console.log(
        `[delete] Could not stop container for ${project.name} — VM may be unreachable`,
      );
    }

    // step 2 — delete all deployments for this project
    await prisma.deployment.deleteMany({
      where: { projectId: id },
    });

    // step 3 — delete the project itself
    await prisma.project.delete({
      where: { id },
    });

    res.json({
      ok: true,
      message: `Project "${project.name}" deleted successfully`,
    });
  } catch (err) {
    next(err);
  }
}

// POST /projects/:id/stop
// stops the container without deleting anything
export async function stopDeployment(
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

    const lastDeployment = await prisma.deployment.findFirst({
      where: { projectId: id },
      orderBy: { createdAt: "desc" },
    });

    if (lastDeployment?.status == "STOPPED") {
      return res.json({
        ok: true,
        message: `Cannot stop deployment — last deployment status is "${lastDeployment?.status}"`,
        depStatus: lastDeployment?.status,
      });
    }

    if (!project) throw new AppError("Project not found", 404);

    await stopContainer({
      vmIp: project.vmIp,
      sshUsername: project.sshUsername,
      sshPrivateKey: decrypt(project.sshPrivateKey).replace(/\\n/g, "\n"),
      containerName: project.name,
    });

    // record a stopped status in the last deployment
    await prisma.deployment.updateMany({
      where: { projectId: id, status: "SUCCESS" },
      data: { status: "STOPPED" }, // repurpose FAILED as "stopped" for now
    });

    res.json({ ok: true, message: `Container "${project.name}" stopped` });
  } catch (err) {
    next(err);
  }
}
