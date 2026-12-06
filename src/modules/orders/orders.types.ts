import type { Role } from "@prisma/client";

export interface OrderViewerIdentity {
  userId?: string;
  role?: Role;
  guestEmail?: string;
}

export interface CancelOrderInput {
  orderNumber: string;
  userId: string;
  role: Role;
  reason: string;
}
