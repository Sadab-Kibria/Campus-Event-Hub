export type UserRole = "STUDENT" | "ORGANIZER" | "ADMIN";

export type PricingTier = "REGULAR" | "STUDENT" | "EARLY_BIRD";

export type NotificationChannel = "EMAIL" | "IN_APP";

export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  venue: string;
  eventDate: string;
  basePriceBdt: number;
  totalSeats: number;
  availableSeats: number;
  organizerId: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  eventId: string;
  userId: string;
  pricingTier: PricingTier;
  finalPriceBdt: number;
  status: BookingStatus;
  notificationChannel: NotificationChannel;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  channel: NotificationChannel;
  recipient: string;
  subject: string;
  message: string;
  sentAt: string;
}

export interface AnalyticsSummary {
  totalEvents: number;
  totalBookings: number;
  confirmedBookings: number;
  totalRevenueBdt: number;
  totalCapacity: number;
  totalBookedSeats: number;
  occupancyRatePercent: number;
}

export interface DatabaseSchema {
  users: User[];
  events: CampusEvent[];
  bookings: Booking[];
  notifications: NotificationRecord[];
}
