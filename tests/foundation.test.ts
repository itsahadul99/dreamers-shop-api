import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp();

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
});
