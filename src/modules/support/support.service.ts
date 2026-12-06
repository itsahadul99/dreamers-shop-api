import { randomInt } from "node:crypto";
import { prisma } from "../../config/prisma.js";
import { emailService } from "../email/email.service.js";
import type {
  CreatedTicketDto,
  CreateTicketInput,
  JoinWaitlistInput,
  WaitlistConfirmationDto,
} from "./support.types.js";

export const supportService = {
  async createTicket(
    input: CreateTicketInput,
    userId?: string
  ): Promise<CreatedTicketDto> {
    const ticketNumber = `DRM-SUP-${randomInt(1000, 9999)}`;

    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNumber,
        userId: userId ?? null,
        name: input.name,
        email: input.email,
        topic: input.topic,
        message: input.message,
      },
    });

    await emailService.sendSupportTicketConfirmationEmail({
      ticketNumber: ticket.ticketNumber,
      name: ticket.name,
      email: ticket.email,
      topic: ticket.topic,
      message: ticket.message,
    });

    return {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      topic: ticket.topic,
      status: ticket.status,
      createdAt: ticket.createdAt.toISOString(),
    };
  },

  async listMemberTickets(userId: string, email: string) {
    return prisma.supportTicket.findMany({
      where: {
        OR: [{ userId }, { email }],
      },
      orderBy: { createdAt: "desc" },
    });
  },

  async joinWaitlist(
    input: JoinWaitlistInput
  ): Promise<WaitlistConfirmationDto> {
    const entry = await prisma.dropWaitlist.upsert({
      where: { email: input.email },
      update: { dropName: input.dropName },
      create: {
        email: input.email,
        dropName: input.dropName,
      },
    });

    await emailService.sendWaitlistConfirmationEmail({
      email: entry.email,
      dropName: entry.dropName,
    });

    return {
      email: entry.email,
      dropName: entry.dropName,
      message: `You're on the ${entry.dropName} early-access list.`,
    };
  },
};
