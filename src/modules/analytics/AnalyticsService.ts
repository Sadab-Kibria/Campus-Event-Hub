import { IBookingRepository, IEventRepository } from "@/domain/repositories";
import { AnalyticsSummary } from "@/domain/types";

/**
 * Module 5: Analytics & Reporting
 * Aggregates total events, confirmed bookings, total revenue (BDT), and seat occupancy rate.
 */
export class AnalyticsService {
  constructor(
    private readonly eventRepo: IEventRepository,
    private readonly bookingRepo: IBookingRepository
  ) {}

  public async getSummary(): Promise<AnalyticsSummary> {
    const [events, bookings] = await Promise.all([
      this.eventRepo.findAll(),
      this.bookingRepo.findAll(),
    ]);

    const confirmed = bookings.filter((b) => b.status === "CONFIRMED");
    const totalRevenueBdt = confirmed.reduce((sum, b) => sum + b.finalPriceBdt, 0);
    const totalCapacity = events.reduce((sum, e) => sum + e.totalSeats, 0);
    const totalBookedSeats = events.reduce(
      (sum, e) => sum + (e.totalSeats - e.availableSeats),
      0
    );

    const occupancyRatePercent =
      totalCapacity > 0
        ? Number(((totalBookedSeats / totalCapacity) * 100).toFixed(2))
        : 0;

    return {
      totalEvents: events.length,
      totalBookings: bookings.length,
      confirmedBookings: confirmed.length,
      totalRevenueBdt,
      totalCapacity,
      totalBookedSeats,
      occupancyRatePercent,
    };
  }
}
