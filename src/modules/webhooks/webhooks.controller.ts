import type { Request, Response } from "express";
import { webhooksService } from "./webhooks.service.js";

export const webhooksController = {
  async handleStripe(
    req: Request & { rawBody?: Buffer },
    res: Response
  ): Promise<void> {
    const result = await webhooksService.handleStripeEvent(
      req.rawBody,
      req.header("stripe-signature"),
      req.body
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  },

  async verifyNylasChallenge(req: Request, res: Response): Promise<void> {
    const challenge = String(req.query.challenge);
    res.status(200).type("text/plain").send(challenge);
  },

  async handleNylas(
    req: Request & { rawBody?: Buffer },
    res: Response
  ): Promise<void> {
    const result = await webhooksService.handleNylasEvent(
      req.rawBody,
      req.header("x-nylas-signature"),
      req.body
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  },
};
