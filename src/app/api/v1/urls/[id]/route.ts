import { NextRequest, NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { urlCache, statsCache } from "@/lib/cache";

export const GET = apiHandler(async (req: NextRequest, ctx) => {
  const url = await prisma.shortUrl.findFirst({
    where: { id: ctx.params.id, apiKeyId: ctx.apiKeyId },
    select: {
      id: true,
      shortCode: true,
      originalUrl: true,
      createdAt: true,
      expiresAt: true,
      maxClicks: true,
      clickCount: true,
    },
  });

  if (!url) throw new NotFoundError("URL", ctx.params.id);

  const baseUrl = `${req.nextUrl.protocol}//${req.nextUrl.host}`;
  return NextResponse.json({
    data: {
      ...url,
      shortUrl: `${baseUrl}/r/${url.shortCode}`,
    },
  });
});

export const DELETE = apiHandler(async (_req: NextRequest, ctx) => {
  const url = await prisma.shortUrl.findFirst({
    where: { id: ctx.params.id, apiKeyId: ctx.apiKeyId },
  });

  if (!url) throw new NotFoundError("URL", ctx.params.id);

  await prisma.shortUrl.delete({ where: { id: url.id } });

  urlCache.invalidate(url.shortCode);
  statsCache.invalidatePrefix(`stats:${url.id}`);

  ctx.log.info({ urlId: url.id, shortCode: url.shortCode }, "url.deleted");

  return NextResponse.json({ data: { deleted: true } });
});
