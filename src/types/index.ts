import { Request } from "express";

// Express Request extended with the decoded JWT user
// Every controller that needs to know "who is this?" uses this type
export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    githubUsername: string;
  };
}

export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
  ) {
    super(message);
  }
}