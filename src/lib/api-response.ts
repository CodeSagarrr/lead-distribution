import { NextResponse } from "next/server";

export function success(data: unknown, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function failure(message: string, status: number) {
  return NextResponse.json({ success: false, error: message }, { status });
}
