import type { Request, Response } from "express";
import { accountService } from "./account.service.js";

export const accountController = {
  async getProfile(req: Request, res: Response): Promise<void> {
    const profile = await accountService.getProfile(req.user!.id);
    res.status(200).json({
      success: true,
      data: { profile },
    });
  },

  async updateProfile(req: Request, res: Response): Promise<void> {
    const profile = await accountService.updateProfile(req.user!.id, req.body);
    res.status(200).json({
      success: true,
      data: { profile },
    });
  },

  async listAddresses(req: Request, res: Response): Promise<void> {
    const addresses = await accountService.listAddresses(req.user!.id);
    res.status(200).json({
      success: true,
      data: { addresses },
    });
  },

  async createAddress(req: Request, res: Response): Promise<void> {
    const address = await accountService.createAddress(req.user!.id, req.body);
    res.status(201).json({
      success: true,
      data: { address },
    });
  },

  async updateAddress(req: Request, res: Response): Promise<void> {
    const address = await accountService.updateAddress(
      req.user!.id,
      req.params.id,
      req.body
    );
    res.status(200).json({
      success: true,
      data: { address },
    });
  },

  async setDefaultAddress(req: Request, res: Response): Promise<void> {
    const address = await accountService.setDefaultAddress(
      req.user!.id,
      req.params.id
    );
    res.status(200).json({
      success: true,
      data: { address },
    });
  },

  async deleteAddress(req: Request, res: Response): Promise<void> {
    const result = await accountService.deleteAddress(
      req.user!.id,
      req.params.id
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  },
};
