import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";

const app = createApp();

function signSuperAdminToken(email = env.ADMIN_EMAIL): string {
  return jwt.sign(
    {
      sub: "test-super-admin",
      email,
      role: "ADMIN",
      type: "access",
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "10m" }
  );
}

describe("Phase 1 — Foundation, Health, CORS & Error Handling", () => {
  it("GET /health returns 200 ok with X-Request-Id", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ok");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("allows ANY localhost origin on any port with credentials", async () => {
    const origins = [
      "http://localhost:3000",
      "http://localhost:5173",
      "http://localhost:8080",
      "http://127.0.0.1:3001",
      "https://localhost:4444",
    ];

    for (const origin of origins) {
      const res = await request(app).get("/health").set("Origin", origin);
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe(origin);
      expect(res.headers["access-control-allow-credentials"]).toBe("true");
    }
  });

  it("allows production dreamersshop.vercel.app and preview origins", async () => {
    const origins = [
      "https://dreamersshop.vercel.app",
      "https://dreamersshop-git-dev-ahadul.vercel.app",
    ];

    for (const origin of origins) {
      const res = await request(app).get("/health").set("Origin", origin);
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe(origin);
    }
  });

  it("blocks unauthorized external browser origins with 403 CORS_FORBIDDEN", async () => {
    const res = await request(app)
      .get("/health")
      .set("Origin", "https://evil-phishing-site.example");

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("CORS_FORBIDDEN");
  });

  it("returns structured 404 JSON for unknown routes", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns structured 400 JSON for malformed JSON payloads", async () => {
    const res = await request(app)
      .post("/api/v1/anything")
      .set("Content-Type", "application/json")
      .send('{"brokenJson": ');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });

  it("enforces Super Admin access and active/inactive toggle on /api/v1/platform/brands", async () => {
    const unauth = await request(app).get("/api/v1/platform/brands");
    expect(unauth.status).toBe(401);

    const nonSuperAdmin = await request(app)
      .get("/api/v1/platform/brands")
      .set(
        "Authorization",
        `Bearer ${signSuperAdminToken("regular-admin@otherbrand.shop")}`
      );
    expect(nonSuperAdmin.status).toBe(403);

    const superToken = signSuperAdminToken(env.superAdminEmails[0]);
    const listRes = await request(app)
      .get("/api/v1/platform/brands")
      .set("Authorization", `Bearer ${superToken}`);
    expect(listRes.status).toBe(200);
    expect(
      listRes.body.data.brands.some(
        (b: { appName: string }) => b.appName === "arvyn"
      )
    ).toBe(true);

    try {
      const pauseRes = await request(app)
        .patch("/api/v1/platform/brands/arvyn")
        .set("Authorization", `Bearer ${superToken}`)
        .send({ isActive: false, inactiveMessage: "Scheduled pause" });
      expect(pauseRes.status).toBe(200);
      expect(pauseRes.body.data.brand.isActive).toBe(false);

      const blockedRes = await request(app)
        .get("/api/v1/catalog/products")
        .set("X-App-Name", "arvyn");
      expect(blockedRes.status).toBe(503);
      expect(blockedRes.body.error.code).toBe("BRAND_INACTIVE");

      const settingsRes = await request(app)
        .get("/api/v1/settings")
        .set("X-App-Name", "arvyn");
      expect(settingsRes.status).toBe(200);
      expect(settingsRes.body.data.settings.brandActive).toBe(false);
    } finally {
      await request(app)
        .patch("/api/v1/platform/brands/arvyn")
        .set("Authorization", `Bearer ${superToken}`)
        .send({
          isActive: true,
          inactiveMessage: "This storefront is temporarily unavailable.",
        });
    }
  });
});
