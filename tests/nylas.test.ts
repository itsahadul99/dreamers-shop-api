import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Role } from "@prisma/client";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import * as nylasConfig from "../src/config/nylas.js";
import { prisma } from "../src/config/prisma.js";
import { emailService } from "../src/modules/email/email.service.js";
import { verifyNylasSignature } from "../src/modules/webhooks/webhooks.service.js";

const app = createApp();

function signTestToken(role: Role): string {
  return jwt.sign(
    {
      sub: `test-${role.toLowerCase()}-id`,
      email: `test-${role.toLowerCase()}@dreamers.studio`,
      role,
      type: "access",
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "10m" }
  );
}

describe("Nylas Email Integration & Webhooks", () => {
  const originalApiKey = env.NYLAS_API_KEY;
  const originalGrantId = env.NYLAS_GRANT_ID;
  const originalDomain = env.NYLAS_TRANSACTIONAL_DOMAIN;
  const originalWebhookSecret = env.NYLAS_WEBHOOK_SECRET;

  afterEach(() => {
    vi.restoreAllMocks();
    env.NYLAS_API_KEY = originalApiKey;
    env.NYLAS_GRANT_ID = originalGrantId;
    env.NYLAS_TRANSACTIONAL_DOMAIN = originalDomain;
    env.NYLAS_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("enforces auth and ADMIN role on /api/v1/email/status", async () => {
    const unauth = await request(app).get("/api/v1/email/status");
    expect(unauth.status).toBe(401);

    const customerRes = await request(app)
      .get("/api/v1/email/status")
      .set("Authorization", `Bearer ${signTestToken(Role.CUSTOMER)}`);
    expect(customerRes.status).toBe(403);

    const adminRes = await request(app)
      .get("/api/v1/email/status")
      .set("Authorization", `Bearer ${signTestToken(Role.ADMIN)}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.success).toBe(true);
    expect(adminRes.body.data.nylas).toMatchObject({
      apiUri: env.NYLAS_API_URI,
      mailFrom: env.MAIL_FROM,
    });
  });

  it("degrades gracefully in fallback mode when NYLAS_API_KEY is unset", async () => {
    env.NYLAS_API_KEY = "";
    env.NYLAS_GRANT_ID = "";

    const res = await request(app)
      .post("/api/v1/email/test")
      .set("Authorization", `Bearer ${signTestToken(Role.ADMIN)}`)
      .send({ to: "buyer@dreamers.studio" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.result.delivered).toBe(false);
    expect(res.body.data.result.mode).toBe("fallback");
    expect(res.body.data.result.messageId).toMatch(/^mock-/);
  });

  it("sends email via Nylas grant API when configured", async () => {
    env.NYLAS_API_KEY = "nyk_test_12345";
    env.NYLAS_GRANT_ID = "grant_test_abc";

    const sendMock = vi.fn().mockResolvedValue({
      data: { id: "msg_nylas_001" },
    });

    vi.spyOn(nylasConfig, "getNylasClient").mockReturnValue({
      messages: { send: sendMock },
    } as unknown as nylasConfig.NylasClient);

    const result = await emailService.sendPasswordResetEmail({
      to: "alice@example.com",
      resetToken: "tok_reset_xyz",
      recipientName: "Alice <Studio>",
    });

    expect(result.delivered).toBe(true);
    expect(result.mode).toBe("grant");
    expect(result.messageId).toBe("msg_nylas_001");
    expect(sendMock).toHaveBeenCalledTimes(1);

    const callArg = sendMock.mock.calls[0][0];
    expect(callArg.identifier).toBe("grant_test_abc");
    expect(callArg.requestBody.to).toEqual([
      { email: "alice@example.com", name: "Alice <Studio>" },
    ]);
    expect(callArg.requestBody.subject).toContain("Arvyn Shop");
    expect(callArg.requestBody.subject).not.toContain("Dreamers");
    expect(callArg.requestBody.body).toContain("Arvyn Shop");
    expect(callArg.requestBody.body).not.toContain("Dreamers");
    expect(callArg.requestBody.body).toContain("Alice &lt;Studio&gt;");
    expect(callArg.requestBody.body).toContain("token=tok_reset_xyz");
  });

  it("renders Arvyn Shop branded templates for orders and support replies", async () => {
    env.NYLAS_API_KEY = "nyk_test_12345";
    env.NYLAS_GRANT_ID = "grant_test_abc";

    const sendMock = vi.fn().mockResolvedValue({
      data: { id: "msg_nylas_002" },
    });

    vi.spyOn(nylasConfig, "getNylasClient").mockReturnValue({
      messages: { send: sendMock },
    } as unknown as nylasConfig.NylasClient);

    await emailService.sendOrderConfirmationEmail({
      orderNumber: "DRM-2026-1001",
      recipientName: "Ahadul",
      recipientEmail: "buyer@example.com",
      totalDisplay: "148.00",
      trackingCode: "DHL-1234-1001-DRM",
      shippingAddress: "Banani, Dhaka",
      items: [
        {
          name: "Heavy Crewneck",
          colour: "Chalk",
          size: "L",
          qty: 1,
          editionStamp: "#014/120",
        },
      ],
    });

    await emailService.sendSupportTicketReplyEmail({
      ticketNumber: "DRM-SUP-4040",
      name: "Ahadul",
      email: "buyer@example.com",
      topic: "Sizing",
      status: "IN_PROGRESS",
      adminReply: "Size L fits relaxed at 520 GSM.",
    });

    expect(sendMock).toHaveBeenCalledTimes(2);
    const orderCall = sendMock.mock.calls[0][0].requestBody;
    expect(orderCall.subject).toBe("Order DRM-2026-1001 Confirmed — Arvyn Shop");
    expect(orderCall.body).toContain("Arvyn Shop");
    expect(orderCall.body).toContain("Heavy Crewneck");
    expect(orderCall.body).toContain("#014/120");
    expect(orderCall.body).not.toContain("Dreamers");

    const replyCall = sendMock.mock.calls[1][0].requestBody;
    expect(replyCall.subject).toContain("Arvyn Shop Studio Desk");
    expect(replyCall.body).toContain("Size L fits relaxed at 520 GSM.");
    expect(replyCall.body).not.toContain("Dreamers");
  });

  it("sends email via Nylas transactionalSend when domain is configured without grantId", async () => {
    env.NYLAS_API_KEY = "nyk_test_12345";
    env.NYLAS_GRANT_ID = "";
    env.NYLAS_TRANSACTIONAL_DOMAIN = "mail.dreamers.shop";

    const txSendMock = vi.fn().mockResolvedValue({
      data: { messageId: "tx_msg_002" },
    });

    vi.spyOn(nylasConfig, "getNylasClient").mockReturnValue({
      transactionalSend: { send: txSendMock },
    } as unknown as nylasConfig.NylasClient);

    const result = await emailService.sendWaitlistConfirmationEmail({
      email: "drop@example.com",
      dropName: "Capsule 05",
    });

    expect(result.delivered).toBe(true);
    expect(result.mode).toBe("transactional_domain");
    expect(result.messageId).toBe("tx_msg_002");
    expect(txSendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        domainName: "mail.dreamers.shop",
      })
    );
  });

  it("responds to Nylas webhook challenge handshake", async () => {
    const missing = await request(app).get("/api/v1/webhooks/nylas");
    expect(missing.status).toBe(400);

    const ok = await request(app).get(
      "/api/v1/webhooks/nylas?challenge=nylas-challenge-token-123"
    );
    expect(ok.status).toBe(200);
    expect(ok.headers["content-type"]).toContain("text/plain");
    expect(ok.text).toBe("nylas-challenge-token-123");
  });

  it("verifies Nylas HMAC-SHA256 webhook signatures and rejects invalid ones", () => {
    const secret = "super-secret-nylas-webhook-key";
    const payload = Buffer.from(
      JSON.stringify({ id: "evt_1", type: "message.send_success" })
    );
    const sig = createHmac("sha256", secret).update(payload).digest("hex");

    expect(verifyNylasSignature(payload, sig, secret)).toBe(true);
    expect(verifyNylasSignature(payload, "deadbeef", secret)).toBe(false);
    expect(verifyNylasSignature(Buffer.from("tampered"), sig, secret)).toBe(
      false
    );
  });

  it("processes and deduplicates signed Nylas webhook events", async () => {
    env.NYLAS_WEBHOOK_SECRET = "test-nylas-webhook-secret";
    const eventId = `nylas-evt-${Date.now()}`;
    const body = {
      id: eventId,
      type: "message.send_success",
      data: { grant_id: "grant_123", object: { message_id: "msg_1" } },
    };
    const raw = JSON.stringify(body);
    const sig = createHmac("sha256", env.NYLAS_WEBHOOK_SECRET)
      .update(raw, "utf8")
      .digest("hex");

    try {
      const badSig = await request(app)
        .post("/api/v1/webhooks/nylas")
        .set("Content-Type", "application/json")
        .set("x-nylas-signature", "0000")
        .send(raw);
      expect(badSig.status).toBe(401);

      const first = await request(app)
        .post("/api/v1/webhooks/nylas")
        .set("Content-Type", "application/json")
        .set("x-nylas-signature", sig)
        .send(raw);
      expect(first.status).toBe(200);
      expect(first.body.data).toEqual({
        received: true,
        type: "message.send_success",
      });

      const replay = await request(app)
        .post("/api/v1/webhooks/nylas")
        .set("Content-Type", "application/json")
        .set("x-nylas-signature", sig)
        .send(raw);
      expect(replay.status).toBe(200);
      expect(replay.body.data).toEqual({ deduplicated: true });
    } finally {
      await prisma.webhookEvent.deleteMany({ where: { eventId } });
    }
  });
});
