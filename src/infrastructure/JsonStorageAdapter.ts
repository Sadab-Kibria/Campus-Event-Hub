import { promises as fs } from "fs";
import path from "path";
import {
  IBookingRepository,
  IEventRepository,
  INotificationRepository,
  IUserRepository,
} from "@/domain/repositories";
import {
  Booking,
  CampusEvent,
  DatabaseSchema,
  NotificationRecord,
  User,
} from "@/domain/types";

const DEFAULT_SEED_DATA: DatabaseSchema = {
  users: [
    {
      id: "usr-student-1",
      name: "Arafat Rahman",
      email: "arafat.cse@student.ruet.ac.bd",
      role: "STUDENT",
      createdAt: "2026-11-20T09:00:00.000Z",
    },
    {
      id: "usr-organizer-1",
      name: "Nadia Islam",
      email: "nadia.organizer@ruet.ac.bd",
      role: "ORGANIZER",
      createdAt: "2026-11-20T09:05:00.000Z",
    },
    {
      id: "usr-admin-1",
      name: "RUET Central Admin",
      email: "admin@ruet.ac.bd",
      role: "ADMIN",
      createdAt: "2026-11-20T09:10:00.000Z",
    },
  ],
  events: [
    {
      id: "evt-techfest-2026",
      title: "RUET CSE TechFest & Hackathon 2026",
      description:
        "Annual inter-university software engineering hackathon, UI/UX showcase, and keynote sessions at RUET Central Auditorium.",
      venue: "RUET Central Auditorium",
      eventDate: "2026-12-20T10:00:00.000Z",
      basePriceBdt: 400,
      totalSeats: 120,
      availableSeats: 120,
      organizerId: "usr-organizer-1",
      createdAt: "2026-11-21T10:00:00.000Z",
    },
    {
      id: "evt-robotics-2026",
      title: "Robotic & Embedded Systems Workshop",
      description:
        "Hands-on microcontroller and autonomous rover workshop organized by RUET Robotics Society.",
      venue: "CSE Seminar Room 302",
      eventDate: "2026-12-26T14:00:00.000Z",
      basePriceBdt: 300,
      totalSeats: 60,
      availableSeats: 60,
      organizerId: "usr-organizer-1",
      createdAt: "2026-11-22T11:30:00.000Z",
    },
  ],
  bookings: [],
  notifications: [],
};

/**
 * DESIGN PATTERN (Structural): Adapter Pattern
 * ---------------------------------------------------------------------------
 * Adapts low-level Node.js filesystem JSON I/O (`fs.readFile` / `fs.writeFile`)
 * to clean domain repository interfaces (`IUserRepository`, `IEventRepository`,
 * `IBookingRepository`, `INotificationRepository`).
 *
 * Services depend strictly on those domain interfaces, allowing this adapter
 * to be swapped for a PostgreSQL/Prisma adapter with zero business-logic edits.
 */
export class JsonStorageAdapter {
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath = path.join(process.cwd(), "data", "db.json")) {
    this.filePath = filePath;
  }

  /**
   * Ensures the parent directory and seed JSON file exist before reading.
   */
  private async ensureInitialized(): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    try {
      await fs.access(this.filePath);
    } catch {
      const initial = structuredClone(DEFAULT_SEED_DATA);
      await fs.writeFile(this.filePath, JSON.stringify(initial, null, 2), "utf-8");
    }
  }

  /**
   * Reads and parses the entire JSON database into a typed DatabaseSchema.
   */
  public async readAll(): Promise<DatabaseSchema> {
    await this.ensureInitialized();
    const raw = await fs.readFile(this.filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      users: parsed.users ?? [],
      events: parsed.events ?? [],
      bookings: parsed.bookings ?? [],
      notifications: parsed.notifications ?? [],
    };
  }

  /**
   * Serializes writes through an in-process promise queue to prevent lost updates.
   */
  public async mutate<T>(mutator: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
    const run = this.writeQueue.then(async () => {
      const db = await this.readAll();
      const result = await mutator(db);
      const tmpPath = `${this.filePath}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), "utf-8");
      await fs.rename(tmpPath, this.filePath);
      return result;
    });

    // Keep queue alive even if a single mutation throws a domain error.
    this.writeQueue = run.then(
      () => undefined,
      () => undefined
    );

    return run;
  }

  public getUserRepository(): IUserRepository {
    return new JsonUserRepositoryAdapter(this);
  }

  public getEventRepository(): IEventRepository {
    return new JsonEventRepositoryAdapter(this);
  }

  public getBookingRepository(): IBookingRepository {
    return new JsonBookingRepositoryAdapter(this);
  }

  public getNotificationRepository(): INotificationRepository {
    return new JsonNotificationRepositoryAdapter(this);
  }
}

class JsonUserRepositoryAdapter implements IUserRepository {
  constructor(private readonly storage: JsonStorageAdapter) {}

  async findAll(): Promise<User[]> {
    const db = await this.storage.readAll();
    return db.users;
  }

  async findById(id: string): Promise<User | null> {
    const db = await this.storage.readAll();
    return db.users.find((u) => u.id === id) ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    const db = await this.storage.readAll();
    return db.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  }

  async save(user: User): Promise<User> {
    return this.storage.mutate((db) => {
      db.users.push(user);
      return user;
    });
  }
}

class JsonEventRepositoryAdapter implements IEventRepository {
  constructor(private readonly storage: JsonStorageAdapter) {}

  async findAll(): Promise<CampusEvent[]> {
    const db = await this.storage.readAll();
    return db.events;
  }

  async findById(id: string): Promise<CampusEvent | null> {
    const db = await this.storage.readAll();
    return db.events.find((e) => e.id === id) ?? null;
  }

  async save(event: CampusEvent): Promise<CampusEvent> {
    return this.storage.mutate((db) => {
      db.events.push(event);
      return event;
    });
  }

  async update(event: CampusEvent): Promise<CampusEvent> {
    return this.storage.mutate((db) => {
      const idx = db.events.findIndex((e) => e.id === event.id);
      if (idx === -1) {
        throw new Error(`Event ${event.id} not found for update`);
      }
      db.events[idx] = event;
      return event;
    });
  }
}

class JsonBookingRepositoryAdapter implements IBookingRepository {
  constructor(private readonly storage: JsonStorageAdapter) {}

  async findAll(): Promise<Booking[]> {
    const db = await this.storage.readAll();
    return db.bookings;
  }

  async findByUserId(userId: string): Promise<Booking[]> {
    const db = await this.storage.readAll();
    return db.bookings.filter((b) => b.userId === userId);
  }

  async findByEventAndUser(eventId: string, userId: string): Promise<Booking | null> {
    const db = await this.storage.readAll();
    return (
      db.bookings.find(
        (b) => b.eventId === eventId && b.userId === userId && b.status === "CONFIRMED"
      ) ?? null
    );
  }

  async save(booking: Booking): Promise<Booking> {
    return this.storage.mutate((db) => {
      db.bookings.push(booking);
      return booking;
    });
  }
}

class JsonNotificationRepositoryAdapter implements INotificationRepository {
  constructor(private readonly storage: JsonStorageAdapter) {}

  async findAll(): Promise<NotificationRecord[]> {
    const db = await this.storage.readAll();
    return db.notifications;
  }

  async findByUserId(userId: string): Promise<NotificationRecord[]> {
    const db = await this.storage.readAll();
    return db.notifications.filter((n) => n.userId === userId);
  }

  async save(record: NotificationRecord): Promise<NotificationRecord> {
    return this.storage.mutate((db) => {
      db.notifications.push(record);
      return record;
    });
  }
}
