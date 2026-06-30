import { Request, Response, NextFunction } from "express";
import { env } from "../config/env";

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  // next is required as 4th param for Express to recognise this as an error handler
  _next: NextFunction,
) {
  console.error(`[ERROR] ${err.message}`);

  res.status(500).json({
    error: "Internal server error",
    // only show the real error message in development
    message: env.isDev ? err.message : undefined,
  });
}
