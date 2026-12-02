import { NextRequest, NextResponse } from "next/server";
import { createServiceContainer } from "@/infrastructure/container";
import { handleApiError } from "@/app/api/_lib/handleApiError";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { authService } = createServiceContainer();
    const users = await authService.listUsers();
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { authService } = createServiceContainer();
    const user = await authService.registerUser({
      name: body.name,
      email: body.email,
      role: body.role,
    });
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
