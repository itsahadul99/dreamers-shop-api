import type { Request, Response } from "express";
import type {
  ListMessagesInput,
  OAuthUrlInput,
} from "./email.types.js";
import { emailService } from "./email.service.js";

export const emailController = {
  async getStatus(_req: Request, res: Response): Promise<void> {
    const status = emailService.getStatus();
    res.status(200).json({
      success: true,
      data: { nylas: status },
    });
  },

  async sendEmail(req: Request, res: Response): Promise<void> {
    const result = await emailService.sendEmail({
      ...req.body,
      strict: true,
    });

    res.status(200).json({
      success: true,
      data: { result },
    });
  },

  async sendTestEmail(req: Request, res: Response): Promise<void> {
    const { to, subject, message } = req.body as {
      to: string;
      subject: string;
      message: string;
    };

    const result = await emailService.sendEmail({
      to: [{ email: to }],
      subject,
      body: `<p>${message.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</p>`,
      strict: false,
    });

    res.status(200).json({
      success: true,
      data: { result },
    });
  },

  async listGrants(_req: Request, res: Response): Promise<void> {
    const grants = await emailService.listGrants();
    res.status(200).json({
      success: true,
      data: { grants },
    });
  },

  async getGrant(req: Request, res: Response): Promise<void> {
    const grant = await emailService.getGrant(req.params.grantId);
    res.status(200).json({
      success: true,
      data: { grant },
    });
  },

  async listMessages(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as ListMessagesInput;
    const result = await emailService.listMessages(query);
    res.status(200).json({
      success: true,
      data: result,
    });
  },

  async getOAuthUrl(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as OAuthUrlInput;
    const result = emailService.getOAuthUrl(query);
    res.status(200).json({
      success: true,
      data: result,
    });
  },

  async exchangeOAuthCode(req: Request, res: Response): Promise<void> {
    const result = await emailService.exchangeOAuthCode(req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  },
};
