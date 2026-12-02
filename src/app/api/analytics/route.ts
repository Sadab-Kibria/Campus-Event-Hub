import { NextResponse } from "next/server";
import { createServiceContainer } from "@/infrastructure/container";
import { handleApiError } from "@/app/api/_lib/handleApiError";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { analyticsService } = createServiceContainer();
    const summary = await analyticsService.getSummary();
    return NextResponse.json({ summary });
  } catch (error) {
    return handleApiError(error);
  }
}
