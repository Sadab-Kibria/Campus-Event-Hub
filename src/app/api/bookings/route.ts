import { NextRequest, NextResponse } from "next/server";
import { createServiceContainer } from "@/infrastructure/container";
import { handleApiError } from "@/app/api/_lib/handleApiError";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get("userId") ?? undefined;
    const { bookingService, notificationRepo } = createServiceContainer();
    const [bookings, notifications] = await Promise.all([
      bookingService.listBookings(userId),
      userId ? notificationRepo.findByUserId(userId) : notificationRepo.findAll(),
    ]);
    return NextResponse.json({ bookings, notifications });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { bookingService } = createServiceContainer();
    const result = await bookingService.bookTicket({
      eventId: body.eventId,
      userId: body.userId,
      pricingTier: body.pricingTier,
      notificationChannel: body.notificationChannel,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
