import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { urlCache } from "@/lib/cache";
import { redirectLimiter } from "@/lib/rate-limiter";
import { generateRequestId } from "@/lib/id";
import { createRequestLogger } from "@/lib/logger";
import { parseBrowser, parseDevice } from "@/lib/ua-parser";
import { NotFoundError, GoneError, RateLimitError, formatError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  const requestId = generateRequestId();
  const log = createRequestLogger(requestId);
  const { code } = params;

  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

    const rl = redirectLimiter.consume(ip);
    if (!rl.allowed) throw new RateLimitError(rl.resetMs);

    let urlData = urlCache.get(code);
    let fullUrl: Awaited<ReturnType<typeof prisma.shortUrl.findUnique>> | null = null;

    if (!urlData) {
      fullUrl = await prisma.shortUrl.findUnique({
        where: { shortCode: code },
      });

      if (!fullUrl) throw new NotFoundError("Short URL", code);

      urlData = { originalUrl: fullUrl.originalUrl, id: fullUrl.id };
      urlCache.set(code, urlData);
    }

    if (!fullUrl) {
      fullUrl = await prisma.shortUrl.findUnique({ where: { shortCode: code } });
    }

    if (fullUrl?.expiresAt && new Date() > fullUrl.expiresAt) {
      urlCache.invalidate(code);
      throw new GoneError("This link has expired");
    }

    if (fullUrl?.maxClicks && fullUrl.clickCount >= fullUrl.maxClicks) {
      urlCache.invalidate(code);
      throw new GoneError("This link has reached its click limit");
    }

    const ua = req.headers.get("user-agent");

    // Fire-and-forget: record click asynchronously
    prisma
      .$transaction([
        prisma.click.create({
          data: {
            urlId: urlData.id,
            apiKeyId: fullUrl!.apiKeyId,
            ip: hashIp(ip),
            userAgent: ua?.slice(0, 512),
            referer: req.headers.get("referer")?.slice(0, 512),
            browser: parseBrowser(ua),
            device: parseDevice(ua),
          },
        }),
        prisma.shortUrl.update({
          where: { id: urlData.id },
          data: { clickCount: { increment: 1 } },
        }),
      ])
      .catch((err) => log.error({ err }, "click.recordFailed"));

    log.info({ code, target: urlData.originalUrl }, "redirect");

    return NextResponse.redirect(urlData.originalUrl, {
      status: 302,
      headers: {
        "x-request-id": requestId,
        "cache-control": "private, no-cache, no-store",
      },
    });
  } catch (err: any) {
    if (err.statusCode) {
      return NextResponse.json(formatError(err, requestId), {
        status: err.statusCode,
      });
    }

    log.error({ err }, "redirect.error");
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Redirect failed", requestId } },
      { status: 500 }
    );
  }
}

/**
 * One-way hash for privacy: we store hashed IPs for unique visitor counting
 * but can't reverse them back to real IPs.
 */
function hashIp(ip: string): string {
  const { createHash } = require("crypto");
  return createHash("sha256").update(ip).digest("hex").slice(0, 16);
}
