import { AsyncLocalStorage } from "node:async_hooks";
import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

const globalForPrisma = globalThis as unknown as {
  controlPrisma?: PrismaClient;
  brandClients?: Map<string, PrismaClient>;
};

export const controlPrisma: PrismaClient =
  globalForPrisma.controlPrisma ??
  new PrismaClient({
    log: env.isDev ? ["warn", "error"] : ["error"],
  });

const brandClients =
  globalForPrisma.brandClients ?? new Map<string, PrismaClient>();

if (!env.isProd) {
  globalForPrisma.controlPrisma = controlPrisma;
  globalForPrisma.brandClients = brandClients;
}

export const prismaStore = new AsyncLocalStorage<PrismaClient>();

export function getPrismaForDatabaseUrl(
  databaseUrl?: string | null
): PrismaClient {
  const target = databaseUrl?.trim();
  if (!target || target === env.DATABASE_URL) {
    return controlPrisma;
  }

  let client = brandClients.get(target);
  if (!client) {
    client = new PrismaClient({
      datasources: { db: { url: target } },
      log: env.isDev ? ["warn", "error"] : ["error"],
    });
    brandClients.set(target, client);
  }
  return client;
}

export function getCurrentPrisma(): PrismaClient {
  return prismaStore.getStore() ?? controlPrisma;
}

export const prisma: PrismaClient = new Proxy(controlPrisma, {
  get(_target, prop) {
    const client = getCurrentPrisma();
    const val = Reflect.get(client, prop, client);
    return typeof val === "function" ? val.bind(client) : val;
  },
});
