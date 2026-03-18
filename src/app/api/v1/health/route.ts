import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const start = performance.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    const dbLatency = Math.round(performance.now() - start);

    return NextResponse.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      checks: {
        database: { status: "up", latencyMs: dbLatency },
      },
    });
  } catch {
    return NextResponse.json(
      {
        status: "unhealthy",
        timestamp: new Date().toISOString(),
        checks: {
          database: { status: "down" },
        },
      },
      { status: 503 }
    );
  }
}
