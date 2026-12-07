import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

function createLimiter(windowMs: number, max: number, message: string) {
  return rateLimit({
    windowMs,
    max: env.isTest ? 10000 : max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMITED",
          message,
        },
      });
    },
  });
}

// General API safety net: 200 requests / 15 min per IP
export const globalLimiter = createLimiter(
  15 * 60 * 1000,
  200,
  "Too many requests. Please slow down and try again shortly."
);

// Strict brute-force limit on login, register, password reset
export const authLimiter = createLimiter(
  15 * 60 * 1000,
  12,
  "Too many authentication attempts. Please wait 15 minutes."
);

// Checkout & order creation protection
export const checkoutLimiter = createLimiter(
  10 * 60 * 1000,
  20,
  "Too many checkout attempts. Please wait a few minutes."
);

// Promo code enumeration protection
export const promoLimiter = createLimiter(
  10 * 60 * 1000,
  15,
  "Too many promo code attempts. Please try again later."
);

// Public review submissions (guests allowed): 5 reviews / 15 min per IP
export const reviewLimiter = createLimiter(
  15 * 60 * 1000,
  5,
  "You're posting reviews too quickly. Please try again in a few minutes."
);

// Support form & Drop waitlist spam protection
export const supportLimiter = createLimiter(
  15 * 60 * 1000,
  5,
  "Too many submissions. Please wait before sending another message."
);
