import crypto from "crypto";
import { ConflictError, NotFoundError, ValidationError } from "@/domain/errors";
import {
  IBookingRepository,
  IEventRepository,
  INotificationRepository,
  IUserRepository,
} from "@/domain/repositories";
import {
  Booking,
  CampusEvent,
  NotificationChannel,
  NotificationRecord,
  PricingTier,
} from "@/domain/types";
import { PricingStrategyResolver } from "@/modules/booking/PricingStrategy";
import { NotificationFactory } from "@/modules/notifications/NotificationFactory";

export interface BookTicketInput {
  eventId: string;
  userId: string;
  pricingTier: PricingTier;
  notificationChannel?: NotificationChannel;
}

export interface BookTicketResult {
  booking: Booking;
  updatedEvent: CampusEvent;
  notification: NotificationRecord;
}

/**
 * Module 3: Ticket Booking & Seat Engine
 * Coordinates seat decrementing, duplicate-booking prevention, dynamic pricing
 * via Strategy Pattern, and confirmation alerts via Factory Method Pattern.
 */
export class BookingService {
  constructor(
    private readonly bookingRepo: IBookingRepository,
    private readonly eventRepo: IEventRepository,
    private readonly userRepo: IUserRepository,
    private readonly notificationRepo?: INotificationRepository
  ) {}

  /**
   * Books a single seat for a user on an event, applying dynamic pricing and
   * sending a confirmation notification.
   */
  public async bookTicket(input: BookTicketInput): Promise<BookTicketResult> {
    const user = await this.userRepo.findById(input.userId);
    if (!user) {
      throw new NotFoundError(`User '${input.userId}' was not found.`);
    }

    const event = await this.eventRepo.findById(input.eventId);
    if (!event) {
      throw new NotFoundError(`Event '${input.eventId}' was not found.`);
    }

    const existingBooking = await this.bookingRepo.findByEventAndUser(
      input.eventId,
      input.userId
    );
    if (existingBooking) {
      throw new ConflictError(
        `User '${user.name}' already holds a confirmed ticket for '${event.title}'.`
      );
    }

    if (event.availableSeats <= 0) {
      throw new ValidationError(`Event '${event.title}' is sold out (0 seats remaining).`);
    }

    const strategy = PricingStrategyResolver.resolve(input.pricingTier);
    const finalPriceBdt = strategy.calculatePrice(event.basePriceBdt);
    const channel: NotificationChannel = input.notificationChannel ?? "EMAIL";

    const updatedEvent: CampusEvent = {
      ...event,
      availableSeats: event.availableSeats - 1,
    };
    await this.eventRepo.update(updatedEvent);

    const booking: Booking = {
      id: `bkg-${crypto.randomUUID().slice(0, 8)}`,
      eventId: event.id,
      userId: user.id,
      pricingTier: strategy.tier,
      finalPriceBdt,
      status: "CONFIRMED",
      notificationChannel: channel,
      createdAt: new Date().toISOString(),
    };
    await this.bookingRepo.save(booking);

    const notifier = NotificationFactory.createNotifier(channel, this.notificationRepo);
    const notification = await notifier.send({
      userId: user.id,
      recipient: channel === "EMAIL" ? user.email : user.id,
      subject: `Ticket Confirmed: ${event.title}`,
      message: `Booking ${booking.id} confirmed for ${event.title} at ${event.venue}. Paid: BDT ${finalPriceBdt} (${strategy.getDiscountLabel()}).`,
    });

    return {
      booking,
      updatedEvent,
      notification,
    };
  }

  public async listBookings(userId?: string): Promise<Booking[]> {
    const bookings = userId
      ? await this.bookingRepo.findByUserId(userId)
      : await this.bookingRepo.findAll();
    return [...bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
