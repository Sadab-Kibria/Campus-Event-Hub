import crypto from "crypto";
import { NotFoundError, ValidationError } from "@/domain/errors";
import { IEventRepository } from "@/domain/repositories";
import { CampusEvent } from "@/domain/types";
import { AuthService } from "@/modules/auth/AuthService";

export interface CreateEventInput {
  title: string;
  description: string;
  venue: string;
  eventDate: string;
  basePriceBdt: number;
  totalSeats: number;
  organizerId: string;
}

/**
 * Module 2: Event Management
 * Enforces organizer authorization, validates event capacity/pricing, and lists events.
 */
export class EventService {
  constructor(
    private readonly eventRepo: IEventRepository,
    private readonly authService: AuthService
  ) {}

  /**
   * Creates a new campus event after verifying organizer authorization and capacity rules.
   */
  public async createEvent(input: CreateEventInput): Promise<CampusEvent> {
    await this.authService.assertCanManageEvents(input.organizerId);

    const title = input.title?.trim();
    const description = input.description?.trim() ?? "";
    const venue = input.venue?.trim();

    if (!title || title.length < 3) {
      throw new ValidationError("Event title must be at least 3 characters long.");
    }
    if (!venue) {
      throw new ValidationError("Event venue is required.");
    }
    if (!input.eventDate || Number.isNaN(Date.parse(input.eventDate))) {
      throw new ValidationError("A valid ISO event date is required.");
    }
    if (!Number.isInteger(input.totalSeats) || input.totalSeats < 1) {
      throw new ValidationError("Total seats must be a positive integer (>= 1).");
    }
    if (typeof input.basePriceBdt !== "number" || Number.isNaN(input.basePriceBdt) || input.basePriceBdt < 0) {
      throw new ValidationError("Base ticket price (BDT) must be a non-negative number.");
    }

    const newEvent: CampusEvent = {
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      title,
      description,
      venue,
      eventDate: new Date(input.eventDate).toISOString(),
      basePriceBdt: Math.round(input.basePriceBdt),
      totalSeats: input.totalSeats,
      availableSeats: input.totalSeats,
      organizerId: input.organizerId,
      createdAt: new Date().toISOString(),
    };

    return this.eventRepo.save(newEvent);
  }

  public async listEvents(): Promise<CampusEvent[]> {
    const events = await this.eventRepo.findAll();
    return [...events].sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  }

  public async getEventById(eventId: string): Promise<CampusEvent> {
    const event = await this.eventRepo.findById(eventId);
    if (!event) {
      throw new NotFoundError(`Event '${eventId}' was not found.`);
    }
    return event;
  }
}
