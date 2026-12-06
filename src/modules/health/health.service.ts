import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import type { LivenessStatusDto, ReadinessStatusDto } from "./health.types.js";

export const healthService = {
  getLiveness(): LivenessStatusDto {
    return {
      service: env.APP_NAME,
      status: "ok",
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  },

  async checkReadiness(): Promise<ReadinessStatusDto | null> {
    const start = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      return {
        status: "ready",
        database: "connected",
        latencyMs: Date.now() - start,
        timestamp: new Date().toISOString(),
      };
    } catch {
      return null;
    }
  },
};
