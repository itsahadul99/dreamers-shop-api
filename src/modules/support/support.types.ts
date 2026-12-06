import type { TicketStatus } from "@prisma/client";

export interface CreateTicketInput {
  name: string;
  email: string;
  topic: string;
  message: string;
}

export interface CreatedTicketDto {
  id: string;
  ticketNumber: string;
  topic: string;
  status: TicketStatus;
  createdAt: string;
}

export interface JoinWaitlistInput {
  email: string;
  dropName: string;
}

export interface WaitlistConfirmationDto {
  email: string;
  dropName: string;
  message: string;
}
