import NylasModule from "nylas";
import { env } from "./env.js";

type NylasConstructor = typeof NylasModule.default;
export type NylasClient = InstanceType<NylasConstructor>;

function resolveNylasConstructor(): NylasConstructor {
  const mod = NylasModule as unknown as {
    default?: NylasConstructor;
  };
  return mod.default ?? (NylasModule as unknown as NylasConstructor);
}

const globalForNylas = globalThis as unknown as {
  nylasClient?: NylasClient | null;
};

/**
 * Lazily creates and caches the singleton Nylas v3 SDK client.
 * Returns null when NYLAS_API_KEY is unset so dev/test runs degrade gracefully.
 */
export function getNylasClient(): NylasClient | null {
  if (!env.NYLAS_API_KEY) {
    return null;
  }

  if (!globalForNylas.nylasClient) {
    const NylasCtor = resolveNylasConstructor();
    globalForNylas.nylasClient = new NylasCtor({
      apiKey: env.NYLAS_API_KEY,
      apiUri: env.NYLAS_API_URI,
    });
  }

  return globalForNylas.nylasClient;
}

/**
 * Parses a standard "Display Name <email@domain>" string into Nylas EmailName format.
 */
export function parseMailFrom(mailFrom: string): {
  name?: string;
  email: string;
} {
  const trimmed = mailFrom.trim();
  const match = trimmed.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    const name = match[1]?.trim();
    const email = match[2].trim();
    return name ? { name, email } : { email };
  }
  return { email: trimmed };
}
