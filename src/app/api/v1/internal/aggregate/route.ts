import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Background analytics aggregation job.
 *
 * Triggered by Vercel Cron every 10 minutes (see vercel.json).
 * Processes unprocessed clicks into daily aggregated stats.
 *
 * This pattern avoids expensive real-time aggregation queries
 * and demonstrates background job / worker concepts.
 */
export async function GET(req: NextRequest) {
  const cronSecret = req.headers.get("authorization")?.replace("Bearer ", "");

  if (process.env.CRON_SECRET && cronSecret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const start = performance.now();
  const log = logger.child({ job: "analytics-aggregation" });

  try {
    const unprocessedClicks = await prisma.click.findMany({
      where: { processed: false },
      take: 1000,
      orderBy: { timestamp: "asc" },
    });

    if (unprocessedClicks.length === 0) {
      log.info("No unprocessed clicks found");
      return NextResponse.json({ processed: 0 });
    }

    log.info({ count: unprocessedClicks.length }, "processing.clicks");

    const grouped = new Map<
      string,
      {
        urlId: string;
        date: string;
        clicks: typeof unprocessedClicks;
      }
    >();

    for (const click of unprocessedClicks) {
      const dateKey = click.timestamp.toISOString().split("T")[0];
      const key = `${click.urlId}:${dateKey}`;

      if (!grouped.has(key)) {
        grouped.set(key, { urlId: click.urlId, date: dateKey, clicks: [] });
      }
      grouped.get(key)!.clicks.push(click);
    }

    let processedCount = 0;

    for (const group of Array.from(grouped.values())) {
      const uniqueIps = new Set(group.clicks.map((c) => c.ip).filter(Boolean));

      const refererCounts = countField(group.clicks, "referer");
      const browserCounts = countField(group.clicks, "browser");
      const deviceCounts = countField(group.clicks, "device");
      const countryCounts = countField(group.clicks, "country");

      await prisma.dailyStats.upsert({
        where: {
          urlId_date: {
            urlId: group.urlId,
            date: new Date(group.date),
          },
        },
        create: {
          urlId: group.urlId,
          date: new Date(group.date),
          clickCount: group.clicks.length,
          uniqueIps: uniqueIps.size,
          topReferers: refererCounts,
          topBrowsers: browserCounts,
          topDevices: deviceCounts,
          topCountries: countryCounts,
        },
        update: {
          clickCount: { increment: group.clicks.length },
          uniqueIps: { increment: uniqueIps.size },
          topReferers: refererCounts,
          topBrowsers: browserCounts,
          topDevices: deviceCounts,
          topCountries: countryCounts,
        },
      });

      processedCount += group.clicks.length;
    }

    await prisma.click.updateMany({
      where: { id: { in: unprocessedClicks.map((c) => c.id) } },
      data: { processed: true },
    });

    const durationMs = Math.round(performance.now() - start);
    log.info({ processedCount, durationMs }, "aggregation.complete");

    return NextResponse.json({
      processed: processedCount,
      groups: grouped.size,
      durationMs,
    });
  } catch (err) {
    log.error({ err }, "aggregation.failed");
    return NextResponse.json(
      { error: "Aggregation failed" },
      { status: 500 }
    );
  }
}

function countField(
  clicks: Array<Record<string, any>>,
  field: string
): Array<{ value: string; count: number }> {
  const counts = new Map<string, number>();
  for (const click of clicks) {
    const val = click[field] ?? "unknown";
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}
