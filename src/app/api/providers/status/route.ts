import { NextResponse } from "next/server";
import { getServerProviderStatuses } from "@/lib/server/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const providers = getServerProviderStatuses();
  return NextResponse.json({
    providers,
    checkedAt: new Date().toISOString(),
  });
}
