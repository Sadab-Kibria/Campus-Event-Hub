import { NextResponse } from "next/server";
import { DomainError } from "@/domain/errors";

export function handleApiError(error: unknown) {
  if (error instanceof DomainError) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode });
  }
  const message =
    error instanceof Error ? error.message : "An unexpected server error occurred.";
  return NextResponse.json({ error: message }, { status: 500 });
}
