import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { getGitHubUser } from "../services/github.service";
import { AppError } from "../types/index";
import { prisma } from "../config/prisma";

// POST /auth/verify
// CLI sends the GitHub access token it got from device flow.
// We verify it's real, find-or-create the user, and return OUR OWN jwt.
export async function verifyAndLogin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { githubToken } = req.body;

    if (!githubToken) {
      throw new AppError("githubToken is required", 400);
    }

    // ask GitHub: who does this token belong to?
    const githubUser = await getGitHubUser(githubToken);

    const existedUser = await prisma.user.findUnique({
      where: { githubUsername: githubUser.login },
    });


    let newUser;
    if (!existedUser) {
      newUser = await prisma.user.create({
        data: { githubUsername: githubUser.login },
      });
    } else {
      newUser = existedUser;
    }

    // create OUR jwt — long lived since this is a CLI, not a web session
    const token = jwt.sign(
      { userId: newUser.id, githubUsername: newUser.githubUsername },
      env.JWT_SECRET,
      { expiresIn: "30d" },
    );

    res.json({ token, githubUsername: newUser.githubUsername });
  } catch (err) {
    next(err);
  }
}
