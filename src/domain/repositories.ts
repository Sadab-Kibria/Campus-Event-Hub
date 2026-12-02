import {
  Booking,
  CampusEvent,
  NotificationRecord,
  User,
} from "./types";

export interface IUserRepository {
  findAll(): Promise<User[]>;
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  save(user: User): Promise<User>;
}

export interface IEventRepository {
  findAll(): Promise<CampusEvent[]>;
  findById(id: string): Promise<CampusEvent | null>;
  save(event: CampusEvent): Promise<CampusEvent>;
  update(event: CampusEvent): Promise<CampusEvent>;
}

export interface IBookingRepository {
  findAll(): Promise<Booking[]>;
  findByUserId(userId: string): Promise<Booking[]>;
  findByEventAndUser(eventId: string, userId: string): Promise<Booking | null>;
  save(booking: Booking): Promise<Booking>;
}

export interface INotificationRepository {
  findAll(): Promise<NotificationRecord[]>;
  findByUserId(userId: string): Promise<NotificationRecord[]>;
  save(record: NotificationRecord): Promise<NotificationRecord>;
}
