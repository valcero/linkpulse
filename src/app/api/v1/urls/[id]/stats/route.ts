import { NextRequest, NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { analyticsQuerySchema } from "@/lib/validators";
import { statsCache } from "@/lib/cache";

export const GET = apiHandler(async (req: NextRequest, ctx) => {
  const searchParams = Object.fromEntries(req.nextUrl.searchParams);
  const { startDate, endDate, page, limit } = analyticsQuerySchema.parse(searchParams);

  const url = await prisma.shortUrl.findFirst({
    where: { id: ctx.params.id, apiKeyId: ctx.apiKeyId },
    select: { id: true, shortCode: true, clickCount: true, createdAt: true },
  });

  if (!url) throw new NotFoundError("URL", ctx.params.id);

  const cacheKey = `stats:${url.id}:${page}:${limit}:${startDate?.toISOString()}:${endDate?.toISOString()}`;
  const cached = statsCache.get(cacheKey);
  if (cached) {
    ctx.log.info("cache.hit.stats");
    return NextResponse.json(cached, {
      headers: { "x-cache": "HIT" },
    });
  }

  const dateFilter: any = {};
  if (startDate) dateFilter.gte = startDate;
  if (endDate) dateFilter.lte = endDate;

  const skip = (page - 1) * limit;

  const [dailyStats, recentClicks, total] = await Promise.all([
    prisma.dailyStats.findMany({
      where: {
        urlId: url.id,
        ...(Object.keys(dateFilter).length > 0 && { date: dateFilter }),
      },
      orderBy: { date: "desc" },
      skip,
      take: limit,
    }),
    prisma.click.findMany({
      where: {
        urlId: url.id,
        ...(Object.keys(dateFilter).length > 0 && { timestamp: dateFilter }),
      },
      orderBy: { timestamp: "desc" },
      take: 10,
      select: {
        timestamp: true,
        country: true,
        device: true,
        browser: true,
        referer: true,
      },
    }),
    prisma.dailyStats.count({
      where: {
        urlId: url.id,
        ...(Object.keys(dateFilter).length > 0 && { date: dateFilter }),
      },
    }),
  ]);

  const totalPages = Math.ceil(total / limit);

  const responseBody = {
    data: {
      urlId: url.id,
      shortCode: url.shortCode,
      totalClicks: url.clickCount,
      dailyStats,
      recentClicks,
    },
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };

  statsCache.set(cacheKey, responseBody, 30_000);

  return NextResponse.json(responseBody, {
    headers: {
      "x-cache": "MISS",
      "cache-control": "private, max-age=30",
    },
  });
});
