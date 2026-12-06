import type { Request, Response } from "express";
import { supportService } from "./support.service.js";

export const supportController = {
  async createTicket(req: Request, res: Response): Promise<void> {
    const ticket = await supportService.createTicket(req.body, req.user?.id);
    res.status(201).json({
      success: true,
      data: { ticket },
    });
  },

  async listTickets(req: Request, res: Response): Promise<void> {
    const tickets = await supportService.listMemberTickets(
      req.user!.id,
      req.user!.email
    );
    res.status(200).json({
      success: true,
      data: { tickets },
    });
  },

  async joinWaitlist(req: Request, res: Response): Promise<void> {
    const result = await supportService.joinWaitlist(req.body);
    res.status(201).json({
      success: true,
      data: result,
    });
  },
};
