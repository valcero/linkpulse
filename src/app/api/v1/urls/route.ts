import { NextRequest, NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/db";
import { createUrlSchema, paginationSchema } from "@/lib/validators";
import { generateShortCode } from "@/lib/id";
import { urlCache } from "@/lib/cache";
import { ConflictError } from "@/lib/errors";

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const body = await req.json();
  const input = createUrlSchema.parse(body);

  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    const existing = await prisma.shortUrl.findFirst({
      where: { originalUrl: input.url, apiKeyId: ctx.apiKeyId },
      orderBy: { createdAt: "desc" },
    });
    if (existing) {
      ctx.log.info({ idempotencyKey }, "idempotent.hit");
      return NextResponse.json(
        { data: formatUrlResponse(existing, req) },
        { status: 200 }
      );
    }
  }

  const shortCode = input.customCode ?? generateShortCode();

  if (input.customCode) {
    const exists = await prisma.shortUrl.findUnique({
      where: { shortCode: input.customCode },
    });
    if (exists) throw new ConflictError(`Short code '${input.customCode}' is already taken`);
  }

  const expiresAt = input.expiresIn
    ? new Date(Date.now() + input.expiresIn * 1000)
    : null;

  const url = await prisma.shortUrl.create({
    data: {
      shortCode,
      originalUrl: input.url,
      expiresAt,
      maxClicks: input.maxClicks ?? null,
      apiKeyId: ctx.apiKeyId,
    },
  });

  urlCache.set(shortCode, { originalUrl: url.originalUrl, id: url.id });

  ctx.log.info({ shortCode, originalUrl: input.url }, "url.created");

  return NextResponse.json({ data: formatUrlResponse(url, req) }, { status: 201 });
});

export const GET = apiHandler(async (req: NextRequest, ctx) => {
  const searchParams = Object.fromEntries(req.nextUrl.searchParams);
  const { page, limit } = paginationSchema.parse(searchParams);
  const skip = (page - 1) * limit;

  const [urls, total] = await Promise.all([
    prisma.shortUrl.findMany({
      where: { apiKeyId: ctx.apiKeyId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        id: true,
        shortCode: true,
        originalUrl: true,
        createdAt: true,
        expiresAt: true,
        maxClicks: true,
        clickCount: true,
      },
    }),
    prisma.shortUrl.count({ where: { apiKeyId: ctx.apiKeyId } }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return NextResponse.json({
    data: urls.map((u) => formatUrlResponse(u, req)),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  });
});

function formatUrlResponse(url: any, req: NextRequest) {
  const baseUrl = `${req.nextUrl.protocol}//${req.nextUrl.host}`;
  return {
    id: url.id,
    shortCode: url.shortCode,
    shortUrl: `${baseUrl}/r/${url.shortCode}`,
    originalUrl: url.originalUrl,
    clickCount: url.clickCount ?? 0,
    maxClicks: url.maxClicks,
    expiresAt: url.expiresAt,
    createdAt: url.createdAt,
  };
}
