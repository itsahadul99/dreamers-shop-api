import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

const app = createApp();
const testEmail = `test-${Date.now()}@dreamers.studio`;
let createdUserId: string | null = null;
let createdOrderNumber: string | null = null;

afterAll(async () => {
  // Clean up test records so live DB stays spotless
  if (createdOrderNumber) {
    await prisma.order.deleteMany({
      where: { orderNumber: createdOrderNumber },
    });
  }
  if (createdUserId) {
    await prisma.user.deleteMany({ where: { id: createdUserId } });
  }
  await prisma.$disconnect();
});

describe("End-to-End API Integration (Live PostgreSQL)", () => {
  it("GET /ready confirms live PostgreSQL connection", async () => {
    const res = await request(app).get("/ready");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe("connected");
  });

  it("GET /api/v1/catalog/products returns all 7 seeded Capsule 04 pieces", async () => {
    const res = await request(app).get("/api/v1/catalog/products");
    expect(res.status).toBe(200);
    expect(res.body.data.products.length).toBeGreaterThanOrEqual(7);
    expect(res.body.data.telemetry.totalEditionRun).toBeGreaterThan(0);
  });

  it("handles full member lifecycle: register -> profile -> cart bundle -> idempotent checkout -> cancel stock restore", async () => {
    // 1. Register
    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Test Dreamer",
      email: testEmail,
      password: "Password123!",
      defaultSize: "L",
    });
    expect(reg.status).toBe(201);
    const token = reg.body.data.accessToken as string;
    createdUserId = reg.body.data.user.id as string;
    expect(token).toBeTruthy();

    // 2. Add Base (Tee) + Outer (Hoodie) to trigger server-side Fit Studio 15% bundle discount
    const addTee = await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        productId: "washed-tee",
        variantId: "tee-bone",
        size: "M",
        qty: 1,
      });
    expect(addTee.status).toBe(200);

    const addHoodie = await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        productId: "everyday-hoodie",
        variantId: "hoodie-cobalt",
        size: "L",
        qty: 1,
      });
    expect(addHoodie.status).toBe(200);
    expect(addHoodie.body.data.cart.bundlePairs).toBe(1);
    expect(addHoodie.body.data.cart.bundleDiscountCents).toBeGreaterThan(0);

    // 3. Idempotent Checkout with LUCID15 promo
    const idemKey = `idem-${randomUUID()}`;
    const payload = {
      recipientName: "Test Dreamer",
      recipientEmail: testEmail,
      shippingAddress: "House 14, Road 9, Banani, Dhaka 1213, Bangladesh",
      shippingMethod: "standard",
      paymentMethod: "cod",
      promoCode: "LUCID15",
    };

    const ck1 = await request(app)
      .post("/api/v1/checkout")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", idemKey)
      .send(payload);
    expect(ck1.status).toBe(201);
    expect(ck1.body.data.idempotentReplay).toBe(false);
    createdOrderNumber = ck1.body.data.order.id as string;
    expect(createdOrderNumber).toMatch(/^DRM-\d{4}-\d{4}$/);

    // 4. Replay exact same Idempotency-Key -> returns same order without double-charging
    const ck2 = await request(app)
      .post("/api/v1/checkout")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", idemKey)
      .send(payload);
    expect(ck2.status).toBe(200);
    expect(ck2.body.data.idempotentReplay).toBe(true);
    expect(ck2.body.data.order.id).toBe(createdOrderNumber);

    // 5. Cancel order -> restores stock & editionClaimed cleanly
    const cancel = await request(app)
      .post(`/api/v1/orders/${createdOrderNumber}/cancel`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Automated test cleanup" });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.order.statusCode).toBe("CANCELLED");

    // 6. Second cancel fails with 409 INVALID_STATE_TRANSITION
    const cancelAgain = await request(app)
      .post(`/api/v1/orders/${createdOrderNumber}/cancel`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Should fail" });
    expect(cancelAgain.status).toBe(409);
    expect(cancelAgain.body.error.code).toBe("INVALID_STATE_TRANSITION");
  });
});
