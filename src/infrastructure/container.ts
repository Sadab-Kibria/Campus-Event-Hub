import { JsonStorageAdapter } from "@/infrastructure/JsonStorageAdapter";
import { AnalyticsService } from "@/modules/analytics/AnalyticsService";
import { AuthService } from "@/modules/auth/AuthService";
import { BookingService } from "@/modules/booking/BookingService";
import { EventService } from "@/modules/events/EventService";

/**
 * Composition root wiring the JsonStorageAdapter repositories into the
 * five domain services used by Next.js API routes.
 */
export function createServiceContainer(dbFilePath?: string) {
  const storage = new JsonStorageAdapter(dbFilePath);
  const userRepo = storage.getUserRepository();
  const eventRepo = storage.getEventRepository();
  const bookingRepo = storage.getBookingRepository();
  const notificationRepo = storage.getNotificationRepository();

  const authService = new AuthService(userRepo);
  const eventService = new EventService(eventRepo, authService);
  const bookingService = new BookingService(
    bookingRepo,
    eventRepo,
    userRepo,
    notificationRepo
  );
  const analyticsService = new AnalyticsService(eventRepo, bookingRepo);

  return {
    storage,
    authService,
    eventService,
    bookingService,
    analyticsService,
    notificationRepo,
  };
}
