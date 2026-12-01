import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError } from "../utils/appError.js";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.requestId;

  // 1. Operational AppError
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, requestId, path: req.originalUrl }, err.message);
    } else {
      logger.warn(
        { code: err.code, requestId, path: req.originalUrl },
        err.message
      );
    }

    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        requestId,
      },
    });
    return;
  }

  // 2. Zod validation error thrown directly
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.flatten().fieldErrors,
        requestId,
      },
    });
    return;
  }

  // 3. Malformed JSON body
  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({
      success: false,
      error: {
        code: "BAD_REQUEST",
        message: "Invalid JSON payload",
        requestId,
      },
    });
    return;
  }

  // 4. Prisma known database constraint errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({
        success: false,
        error: {
          code: "CONFLICT",
          message: "A record with this unique value already exists",
          details: env.isProd ? undefined : { target: err.meta?.target },
          requestId,
        },
      });
      return;
    }

    if (err.code === "P2025") {
      res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Requested resource was not found",
          requestId,
        },
      });
      return;
    }

    if (err.code === "P2003") {
      res.status(400).json({
        success: false,
        error: {
          code: "BAD_REQUEST",
          message: "Referenced resource does not exist",
          requestId,
        },
      });
      return;
    }
  }

  // 5. Unexpected / Programming errors — never leak internals in production
  logger.error({ err, requestId, path: req.originalUrl }, "Unhandled API error");

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: env.isProd
        ? "An unexpected error occurred"
        : err instanceof Error
        ? err.message
        : "An unexpected error occurred",
      requestId,
    },
  });
}
