import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { REFRESH_COOKIE_NAME, authService } from "./auth.service.js";

function setRefreshCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? "none" : "lax",
    expires: expiresAt,
    path: "/api/v1/auth",
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? "none" : "lax",
    path: "/api/v1/auth",
  });
}

export const authController = {
  async register(req: Request, res: Response): Promise<void> {
    const result = await authService.register(req.body, {
      userAgent: req.header("user-agent"),
      ipAddress: req.ip,
    });

    setRefreshCookie(res, result.rawRefreshToken, result.expiresAt);

    res.status(201).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  },

  async login(req: Request, res: Response): Promise<void> {
    const result = await authService.login(req.body, {
      userAgent: req.header("user-agent"),
      ipAddress: req.ip,
    });

    setRefreshCookie(res, result.rawRefreshToken, result.expiresAt);

    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  },

  async refresh(req: Request, res: Response): Promise<void> {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    try {
      const result = await authService.refresh(rawToken, {
        userAgent: req.header("user-agent"),
        ipAddress: req.ip,
      });

      setRefreshCookie(res, result.rawRefreshToken, result.expiresAt);

      res.status(200).json({
        success: true,
        data: {
          user: result.user,
          accessToken: result.accessToken,
        },
      });
    } catch (err) {
      clearRefreshCookie(res);
      throw err;
    }
  },

  async logout(req: Request, res: Response): Promise<void> {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await authService.logout(rawToken);
    clearRefreshCookie(res);

    res.status(200).json({
      success: true,
      data: { message: "Signed out successfully" },
    });
  },

  async logoutAll(req: Request, res: Response): Promise<void> {
    await authService.logoutAll(req.user!.id);
    clearRefreshCookie(res);

    res.status(200).json({
      success: true,
      data: { message: "Signed out of all devices" },
    });
  },

  async getMe(req: Request, res: Response): Promise<void> {
    const user = await authService.getMe(req.user!.id);
    res.status(200).json({
      success: true,
      data: { user },
    });
  },

  async forgotPassword(req: Request, res: Response): Promise<void> {
    const result = await authService.forgotPassword(req.body.email);
    res.status(200).json({
      success: true,
      data: {
        message:
          "If an account exists for that email, a password reset link has been sent.",
        ...(result.resetTokenForDev
          ? { devResetToken: result.resetTokenForDev }
          : {}),
      },
    });
  },

  async resetPassword(req: Request, res: Response): Promise<void> {
    await authService.resetPassword(req.body.token, req.body.newPassword);
    clearRefreshCookie(res);
    res.status(200).json({
      success: true,
      data: { message: "Password updated. Please sign in with your new password." },
    });
  },

  async changePassword(req: Request, res: Response): Promise<void> {
    await authService.changePassword(
      req.user!.id,
      req.body.currentPassword,
      req.body.newPassword
    );
    clearRefreshCookie(res);
    res.status(200).json({
      success: true,
      data: { message: "Password changed. Please sign in again." },
    });
  },
};
