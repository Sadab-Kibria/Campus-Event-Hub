import { ConflictError, NotFoundError, ValidationError } from "@/domain/errors";
import {
  IBookingRepository,
  IEventRepository,
  INotificationRepository,
  IUserRepository,
} from "@/domain/repositories";
import { Booking, CampusEvent, NotificationRecord, User } from "@/domain/types";
import { BookingService } from "@/modules/booking/BookingService";
import {
  EarlyBirdPricingStrategy,
  PricingStrategyResolver,
  RegularPricingStrategy,
  StudentPricingStrategy,
} from "@/modules/booking/PricingStrategy";
import {
  EmailNotifier,
  InAppNotifier,
  NotificationFactory,
} from "@/modules/notifications/NotificationFactory";

function createMockRepos() {
  const bookingRepo: jest.Mocked<IBookingRepository> = {
    findAll: jest.fn(),
    findByUserId: jest.fn(),
    findByEventAndUser: jest.fn(),
    save: jest.fn(async (b: Booking) => b),
  };

  const eventRepo: jest.Mocked<IEventRepository> = {
    findAll: jest.fn(),
    findById: jest.fn(),
    save: jest.fn(async (e: CampusEvent) => e),
    update: jest.fn(async (e: CampusEvent) => e),
  };

  const userRepo: jest.Mocked<IUserRepository> = {
    findAll: jest.fn(),
    findById: jest.fn(),
    findByEmail: jest.fn(),
    save: jest.fn(async (u: User) => u),
  };

  const notificationRepo: jest.Mocked<INotificationRepository> = {
    findAll: jest.fn(),
    findByUserId: jest.fn(),
    save: jest.fn(async (n: NotificationRecord) => n),
  };

  return { bookingRepo, eventRepo, userRepo, notificationRepo };
}

const sampleStudent: User = {
  id: "usr-stu-1",
  name: "Tahmid Hasan",
  email: "tahmid@student.ruet.ac.bd",
  role: "STUDENT",
  createdAt: "2026-11-25T10:00:00.000Z",
};

const sampleEvent: CampusEvent = {
  id: "evt-1",
  title: "RUET Software Fair",
  description: "Annual showcase",
  venue: "RUET Auditorium",
  eventDate: "2026-12-20T10:00:00.000Z",
  basePriceBdt: 400,
  totalSeats: 100,
  availableSeats: 10,
  organizerId: "usr-org-1",
  createdAt: "2026-11-25T10:00:00.000Z",
};

describe("PricingStrategy (Strategy Pattern)", () => {
  it("calculates 100% price for RegularPricingStrategy", () => {
    const strategy = new RegularPricingStrategy();
    expect(strategy.calculatePrice(400)).toBe(400);
    expect(strategy.getDiscountLabel()).toContain("100%");
  });

  it("calculates 50% discounted price for StudentPricingStrategy", () => {
    const strategy = new StudentPricingStrategy();
    expect(strategy.calculatePrice(400)).toBe(200);
    expect(strategy.getDiscountLabel()).toContain("50%");
  });

  it("calculates 25% discounted price for EarlyBirdPricingStrategy", () => {
    const strategy = new EarlyBirdPricingStrategy();
    expect(strategy.calculatePrice(400)).toBe(300);
    expect(strategy.getDiscountLabel()).toContain("25%");
  });

  it("rejects negative base prices and unsupported pricing tiers", () => {
    const strategy = new RegularPricingStrategy();
    expect(() => strategy.calculatePrice(-50)).toThrow(ValidationError);
    expect(() => PricingStrategyResolver.resolve("VIP" as never)).toThrow(ValidationError);
  });
});

describe("NotificationFactory (Factory Method Pattern)", () => {
  it("creates EmailNotifier for EMAIL channel and formats recipient lowercase", async () => {
    const { notificationRepo } = createMockRepos();
    const notifier = NotificationFactory.createNotifier("EMAIL", notificationRepo);

    expect(notifier).toBeInstanceOf(EmailNotifier);
    const record = await notifier.send({
      userId: "usr-1",
      recipient: "Tahmid@Student.RUET.AC.BD ",
      subject: "Confirmed",
      message: "Ticket issued",
    });

    expect(record.channel).toBe("EMAIL");
    expect(record.recipient).toBe("tahmid@student.ruet.ac.bd");
    expect(notificationRepo.save).toHaveBeenCalledTimes(1);
  });

  it("creates InAppNotifier for IN_APP channel and works without repository", async () => {
    const notifier = NotificationFactory.createNotifier("IN_APP");

    expect(notifier).toBeInstanceOf(InAppNotifier);
    const record = await notifier.send({
      userId: "usr-1",
      recipient: "usr-1",
      subject: "Reminder",
      message: "Event tomorrow",
    });

    expect(record.channel).toBe("IN_APP");
    expect(record.recipient).toBe("in-app:usr-1");
  });

  it("throws ValidationError for unsupported notification channel", () => {
    expect(() => NotificationFactory.createNotifier("SMS" as never)).toThrow(
      ValidationError
    );
  });
});

describe("BookingService (Ticket Booking & Seat Engine)", () => {
  it("books a ticket with STUDENT pricing, decrements seat count, and sends notification", async () => {
    const { bookingRepo, eventRepo, userRepo, notificationRepo } = createMockRepos();
    userRepo.findById.mockResolvedValue(sampleStudent);
    eventRepo.findById.mockResolvedValue({ ...sampleEvent });
    bookingRepo.findByEventAndUser.mockResolvedValue(null);

    const service = new BookingService(bookingRepo, eventRepo, userRepo, notificationRepo);
    const result = await service.bookTicket({
      eventId: sampleEvent.id,
      userId: sampleStudent.id,
      pricingTier: "STUDENT",
      notificationChannel: "IN_APP",
    });

    expect(result.booking.finalPriceBdt).toBe(200);
    expect(result.booking.status).toBe("CONFIRMED");
    expect(result.updatedEvent.availableSeats).toBe(9);
    expect(result.notification.channel).toBe("IN_APP");
    expect(eventRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: sampleEvent.id, availableSeats: 9 })
    );
    expect(bookingRepo.save).toHaveBeenCalledTimes(1);
    expect(notificationRepo.save).toHaveBeenCalledTimes(1);
  });

  it("applies EARLY_BIRD discount and defaults notification channel to EMAIL", async () => {
    const { bookingRepo, eventRepo, userRepo, notificationRepo } = createMockRepos();
    userRepo.findById.mockResolvedValue(sampleStudent);
    eventRepo.findById.mockResolvedValue({ ...sampleEvent });
    bookingRepo.findByEventAndUser.mockResolvedValue(null);

    const service = new BookingService(bookingRepo, eventRepo, userRepo, notificationRepo);
    const result = await service.bookTicket({
      eventId: sampleEvent.id,
      userId: sampleStudent.id,
      pricingTier: "EARLY_BIRD",
    });

    expect(result.booking.finalPriceBdt).toBe(300);
    expect(result.notification.channel).toBe("EMAIL");
    expect(result.notification.recipient).toBe(sampleStudent.email);
  });

  it("prevents duplicate bookings for the same user and event", async () => {
    const { bookingRepo, eventRepo, userRepo, notificationRepo } = createMockRepos();
    userRepo.findById.mockResolvedValue(sampleStudent);
    eventRepo.findById.mockResolvedValue({ ...sampleEvent });
    bookingRepo.findByEventAndUser.mockResolvedValue({
      id: "bkg-existing",
      eventId: sampleEvent.id,
      userId: sampleStudent.id,
      pricingTier: "REGULAR",
      finalPriceBdt: 400,
      status: "CONFIRMED",
      notificationChannel: "EMAIL",
      createdAt: "2026-11-26T10:00:00.000Z",
    });

    const service = new BookingService(bookingRepo, eventRepo, userRepo, notificationRepo);

    await expect(
      service.bookTicket({
        eventId: sampleEvent.id,
        userId: sampleStudent.id,
        pricingTier: "REGULAR",
      })
    ).rejects.toThrow(ConflictError);

    expect(eventRepo.update).not.toHaveBeenCalled();
    expect(bookingRepo.save).not.toHaveBeenCalled();
  });

  it("rejects booking when no seats remain", async () => {
    const { bookingRepo, eventRepo, userRepo, notificationRepo } = createMockRepos();
    userRepo.findById.mockResolvedValue(sampleStudent);
    eventRepo.findById.mockResolvedValue({ ...sampleEvent, availableSeats: 0 });
    bookingRepo.findByEventAndUser.mockResolvedValue(null);

    const service = new BookingService(bookingRepo, eventRepo, userRepo, notificationRepo);

    await expect(
      service.bookTicket({
        eventId: sampleEvent.id,
        userId: sampleStudent.id,
        pricingTier: "REGULAR",
      })
    ).rejects.toThrow(ValidationError);

    expect(bookingRepo.save).not.toHaveBeenCalled();
  });

  it("throws NotFoundError when user or event does not exist", async () => {
    const { bookingRepo, eventRepo, userRepo } = createMockRepos();
    userRepo.findById.mockResolvedValue(null);

    const service = new BookingService(bookingRepo, eventRepo, userRepo);
    await expect(
      service.bookTicket({
        eventId: "evt-missing",
        userId: "usr-missing",
        pricingTier: "REGULAR",
      })
    ).rejects.toThrow(NotFoundError);

    userRepo.findById.mockResolvedValue(sampleStudent);
    eventRepo.findById.mockResolvedValue(null);

    await expect(
      service.bookTicket({
        eventId: "evt-missing",
        userId: sampleStudent.id,
        pricingTier: "REGULAR",
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("lists all bookings or filters by userId sorted newest first", async () => {
    const { bookingRepo, eventRepo, userRepo } = createMockRepos();
    const older: Booking = {
      id: "bkg-1",
      eventId: "evt-1",
      userId: "usr-stu-1",
      pricingTier: "REGULAR",
      finalPriceBdt: 400,
      status: "CONFIRMED",
      notificationChannel: "EMAIL",
      createdAt: "2026-11-20T10:00:00.000Z",
    };
    const newer: Booking = {
      ...older,
      id: "bkg-2",
      createdAt: "2026-11-22T10:00:00.000Z",
    };

    bookingRepo.findAll.mockResolvedValue([older, newer]);
    bookingRepo.findByUserId.mockResolvedValue([newer]);

    const service = new BookingService(bookingRepo, eventRepo, userRepo);
    const all = await service.listBookings();
    expect(all.map((b) => b.id)).toEqual(["bkg-2", "bkg-1"]);

    const byUser = await service.listBookings("usr-stu-1");
    expect(byUser).toHaveLength(1);
    expect(bookingRepo.findByUserId).toHaveBeenCalledWith("usr-stu-1");
  });
});
