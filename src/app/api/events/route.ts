import { NextRequest, NextResponse } from "next/server";
import { createServiceContainer } from "@/infrastructure/container";
import { handleApiError } from "@/app/api/_lib/handleApiError";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { eventService } = createServiceContainer();
    const events = await eventService.listEvents();
    return NextResponse.json({ events });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { eventService } = createServiceContainer();
    const event = await eventService.createEvent({
      title: body.title,
      description: body.description ?? "",
      venue: body.venue,
      eventDate: body.eventDate,
      basePriceBdt: Number(body.basePriceBdt),
      totalSeats: Number(body.totalSeats),
      organizerId: body.organizerId,
    });
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
