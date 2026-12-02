import { promises as fs } from "fs";
import os from "os";
import path from "path";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/domain/errors";
import {
  IBookingRepository,
  IEventRepository,
  IUserRepository,
} from "@/domain/repositories";
import { Booking, CampusEvent, User } from "@/domain/types";
import { JsonStorageAdapter } from "@/infrastructure/JsonStorageAdapter";
import { AnalyticsService } from "@/modules/analytics/AnalyticsService";
import { AuthService } from "@/modules/auth/AuthService";
import { EventService } from "@/modules/events/EventService";

function createMockUserRepo(): jest.Mocked<IUserRepository> {
  return {
    findAll: jest.fn(),
    findById: jest.fn(),
    findByEmail: jest.fn(),
    save: jest.fn(async (u: User) => u),
  };
}

function createMockEventRepo(): jest.Mocked<IEventRepository> {
  return {
    findAll: jest.fn(),
    findById: jest.fn(),
    save: jest.fn(async (e: CampusEvent) => e),
    update: jest.fn(async (e: CampusEvent) => e),
  };
}

function createMockBookingRepo(): jest.Mocked<IBookingRepository> {
  return {
    findAll: jest.fn(),
    findByUserId: jest.fn(),
    findByEventAndUser: jest.fn(),
    save: jest.fn(async (b: Booking) => b),
  };
}

describe("AuthService (Authentication & Role Management)", () => {
  it("registers valid STUDENT, ORGANIZER, and ADMIN users with normalized email", async () => {
    const userRepo = createMockUserRepo();
    userRepo.findByEmail.mockResolvedValue(null);
    const authService = new AuthService(userRepo);

    const user = await authService.registerUser({
      name: "  Sadia Afrin  ",
      email: "  Sadia@RUET.AC.BD ",
      role: "ORGANIZER",
    });

    expect(user.name).toBe("Sadia Afrin");
    expect(user.email).toBe("sadia@ruet.ac.bd");
    expect(user.role).toBe("ORGANIZER");
    expect(userRepo.save).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid emails, short names, invalid roles, and duplicate emails", async () => {
    const userRepo = createMockUserRepo();
    const authService = new AuthService(userRepo);

    await expect(
      authService.registerUser({ name: "A", email: "a@ruet.ac.bd", role: "STUDENT" })
    ).rejects.toThrow(ValidationError);

    await expect(
      authService.registerUser({ name: "Valid Name", email: "not-an-email", role: "STUDENT" })
    ).rejects.toThrow(ValidationError);

    await expect(
      authService.registerUser({
        name: "Valid Name",
        email: "valid@ruet.ac.bd",
        role: "GUEST" as never,
      })
    ).rejects.toThrow(ValidationError);

    userRepo.findByEmail.mockResolvedValue({
      id: "usr-1",
      name: "Existing",
      email: "valid@ruet.ac.bd",
      role: "STUDENT",
      createdAt: "2026-11-20T09:00:00.000Z",
    });

    await expect(
      authService.registerUser({
        name: "Valid Name",
        email: "valid@ruet.ac.bd",
        role: "STUDENT",
      })
    ).rejects.toThrow(ConflictError);
  });

  it("enforces organizer/admin authorization checks", async () => {
    const userRepo = createMockUserRepo();
    const authService = new AuthService(userRepo);

    await expect(authService.assertCanManageEvents("")).rejects.toThrow(UnauthorizedError);

    userRepo.findById.mockResolvedValue(null);
    await expect(authService.assertCanManageEvents("usr-none")).rejects.toThrow(
      UnauthorizedError
    );

    userRepo.findById.mockResolvedValue({
      id: "usr-stu",
      name: "Student",
      email: "stu@ruet.ac.bd",
      role: "STUDENT",
      createdAt: "2026-11-20T09:00:00.000Z",
    });
    await expect(authService.assertCanManageEvents("usr-stu")).rejects.toThrow(
      UnauthorizedError
    );

    userRepo.findById.mockResolvedValue({
      id: "usr-adm",
      name: "Admin",
      email: "admin@ruet.ac.bd",
      role: "ADMIN",
      createdAt: "2026-11-20T09:00:00.000Z",
    });
    const authorized = await authService.assertCanManageEvents("usr-adm");
    expect(authorized.role).toBe("ADMIN");
  });
});

describe("EventService (Event Management)", () => {
  it("allows ORGANIZER to create event and initializes availableSeats = totalSeats", async () => {
    const userRepo = createMockUserRepo();
    const eventRepo = createMockEventRepo();
    userRepo.findById.mockResolvedValue({
      id: "usr-org",
      name: "Organizer",
      email: "org@ruet.ac.bd",
      role: "ORGANIZER",
      createdAt: "2026-11-20T09:00:00.000Z",
    });

    const authService = new AuthService(userRepo);
    const eventService = new EventService(eventRepo, authService);

    const created = await eventService.createEvent({
      title: "RUET Innovation Summit",
      description: "Startup pitching",
      venue: "Central Auditorium",
      eventDate: "2026-12-29T10:00:00.000Z",
      basePriceBdt: 500,
      totalSeats: 80,
      organizerId: "usr-org",
    });

    expect(created.availableSeats).toBe(80);
    expect(created.totalSeats).toBe(80);
    expect(eventRepo.save).toHaveBeenCalledTimes(1);
  });

  it("blocks STUDENT from creating events and validates capacity, price, and metadata", async () => {
    const userRepo = createMockUserRepo();
    const eventRepo = createMockEventRepo();
    const authService = new AuthService(userRepo);
    const eventService = new EventService(eventRepo, authService);

    userRepo.findById.mockResolvedValue({
      id: "usr-stu",
      name: "Student",
      email: "stu@ruet.ac.bd",
      role: "STUDENT",
      createdAt: "2026-11-20T09:00:00.000Z",
    });

    await expect(
      eventService.createEvent({
        title: "Unauthorized Event",
        description: "",
        venue: "Hall",
        eventDate: "2026-12-29T10:00:00.000Z",
        basePriceBdt: 200,
        totalSeats: 20,
        organizerId: "usr-stu",
      })
    ).rejects.toThrow(UnauthorizedError);

    userRepo.findById.mockResolvedValue({
      id: "usr-org",
      name: "Organizer",
      email: "org@ruet.ac.bd",
      role: "ORGANIZER",
      createdAt: "2026-11-20T09:00:00.000Z",
    });

    await expect(
      eventService.createEvent({
        title: "AB",
        description: "",
        venue: "Hall",
        eventDate: "2026-12-29T10:00:00.000Z",
        basePriceBdt: 200,
        totalSeats: 20,
        organizerId: "usr-org",
      })
    ).rejects.toThrow(ValidationError);

    await expect(
      eventService.createEvent({
        title: "Valid Event",
        description: "",
        venue: "Hall",
        eventDate: "2026-12-29T10:00:00.000Z",
        basePriceBdt: 200,
        totalSeats: 0,
        organizerId: "usr-org",
      })
    ).rejects.toThrow(ValidationError);

    await expect(
      eventService.createEvent({
        title: "Valid Event",
        description: "",
        venue: "Hall",
        eventDate: "2026-12-29T10:00:00.000Z",
        basePriceBdt: -10,
        totalSeats: 20,
        organizerId: "usr-org",
      })
    ).rejects.toThrow(ValidationError);
  });

  it("lists events sorted chronologically and throws NotFoundError on unknown id", async () => {
    const userRepo = createMockUserRepo();
    const eventRepo = createMockEventRepo();
    eventRepo.findAll.mockResolvedValue([
      {
        id: "evt-later",
        title: "Later",
        description: "",
        venue: "V1",
        eventDate: "2026-12-30T10:00:00.000Z",
        basePriceBdt: 100,
        totalSeats: 10,
        availableSeats: 10,
        organizerId: "usr-org",
        createdAt: "2026-11-20T09:00:00.000Z",
      },
      {
        id: "evt-sooner",
        title: "Sooner",
        description: "",
        venue: "V2",
        eventDate: "2026-12-10T10:00:00.000Z",
        basePriceBdt: 100,
        totalSeats: 10,
        availableSeats: 10,
        organizerId: "usr-org",
        createdAt: "2026-11-20T09:00:00.000Z",
      },
    ]);
    eventRepo.findById.mockResolvedValue(null);

    const eventService = new EventService(eventRepo, new AuthService(userRepo));
    const sorted = await eventService.listEvents();
    expect(sorted.map((e) => e.id)).toEqual(["evt-sooner", "evt-later"]);
    await expect(eventService.getEventById("missing")).rejects.toThrow(NotFoundError);
  });
});

describe("AnalyticsService (Analytics & Reporting)", () => {
  it("computes total events, confirmed bookings, BDT revenue, and occupancy rate", async () => {
    const eventRepo = createMockEventRepo();
    const bookingRepo = createMockBookingRepo();

    eventRepo.findAll.mockResolvedValue([
      {
        id: "evt-1",
        title: "Event 1",
        description: "",
        venue: "Auditorium",
        eventDate: "2026-12-20T10:00:00.000Z",
        basePriceBdt: 400,
        totalSeats: 100,
        availableSeats: 75,
        organizerId: "usr-org",
        createdAt: "2026-11-20T09:00:00.000Z",
      },
      {
        id: "evt-2",
        title: "Event 2",
        description: "",
        venue: "Seminar",
        eventDate: "2026-12-22T10:00:00.000Z",
        basePriceBdt: 200,
        totalSeats: 100,
        availableSeats: 100,
        organizerId: "usr-org",
        createdAt: "2026-11-20T09:00:00.000Z",
      },
    ]);

    bookingRepo.findAll.mockResolvedValue([
      {
        id: "bkg-1",
        eventId: "evt-1",
        userId: "u1",
        pricingTier: "REGULAR",
        finalPriceBdt: 400,
        status: "CONFIRMED",
        notificationChannel: "EMAIL",
        createdAt: "2026-11-21T10:00:00.000Z",
      },
      {
        id: "bkg-2",
        eventId: "evt-1",
        userId: "u2",
        pricingTier: "STUDENT",
        finalPriceBdt: 200,
        status: "CONFIRMED",
        notificationChannel: "IN_APP",
        createdAt: "2026-11-21T10:05:00.000Z",
      },
      {
        id: "bkg-3",
        eventId: "evt-1",
        userId: "u3",
        pricingTier: "REGULAR",
        finalPriceBdt: 400,
        status: "CANCELLED",
        notificationChannel: "EMAIL",
        createdAt: "2026-11-21T10:10:00.000Z",
      },
    ]);

    const analytics = new AnalyticsService(eventRepo, bookingRepo);
    const summary = await analytics.getSummary();

    expect(summary).toEqual({
      totalEvents: 2,
      totalBookings: 3,
      confirmedBookings: 2,
      totalRevenueBdt: 600,
      totalCapacity: 200,
      totalBookedSeats: 25,
      occupancyRatePercent: 12.5,
    });
  });

  it("returns 0% occupancy when there are no events", async () => {
    const eventRepo = createMockEventRepo();
    const bookingRepo = createMockBookingRepo();
    eventRepo.findAll.mockResolvedValue([]);
    bookingRepo.findAll.mockResolvedValue([]);

    const analytics = new AnalyticsService(eventRepo, bookingRepo);
    const summary = await analytics.getSummary();
    expect(summary.occupancyRatePercent).toBe(0);
    expect(summary.totalRevenueBdt).toBe(0);
  });
});

describe("JsonStorageAdapter (Adapter Pattern)", () => {
  it("seeds and persists domain entities to JSON storage via repository interfaces", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ceh-test-"));
    const dbFile = path.join(tempDir, "db.json");

    try {
      const adapter = new JsonStorageAdapter(dbFile);
      const userRepo = adapter.getUserRepository();
      const eventRepo = adapter.getEventRepository();
      const bookingRepo = adapter.getBookingRepository();
      const notificationRepo = adapter.getNotificationRepository();

      const seededUsers = await userRepo.findAll();
      expect(seededUsers.length).toBeGreaterThanOrEqual(3);

      const newUser: User = {
        id: "usr-temp-1",
        name: "Temp Student",
        email: "temp@ruet.ac.bd",
        role: "STUDENT",
        createdAt: new Date().toISOString(),
      };
      await userRepo.save(newUser);
      expect(await userRepo.findByEmail("TEMP@RUET.AC.BD")).toEqual(newUser);

      const events = await eventRepo.findAll();
      const firstEvent = events[0];
      await eventRepo.update({
        ...firstEvent,
        availableSeats: firstEvent.availableSeats - 1,
      });
      const updated = await eventRepo.findById(firstEvent.id);
      expect(updated?.availableSeats).toBe(firstEvent.availableSeats - 1);

      await bookingRepo.save({
        id: "bkg-temp-1",
        eventId: firstEvent.id,
        userId: newUser.id,
        pricingTier: "STUDENT",
        finalPriceBdt: 200,
        status: "CONFIRMED",
        notificationChannel: "EMAIL",
        createdAt: new Date().toISOString(),
      });
      expect(await bookingRepo.findByEventAndUser(firstEvent.id, newUser.id)).not.toBeNull();

      await notificationRepo.save({
        id: "ntf-temp-1",
        userId: newUser.id,
        channel: "EMAIL",
        recipient: newUser.email,
        subject: "Test",
        message: "Body",
        sentAt: new Date().toISOString(),
      });
      expect(await notificationRepo.findByUserId(newUser.id)).toHaveLength(1);
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});
