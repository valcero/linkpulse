import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateRequestId } from "@/lib/id";
import { randomBytes } from "crypto";
import { z } from "zod";

const createKeySchema = z.object({
  name: z.string().min(1).max(100),
});

/**
 * Public endpoint to create API keys (no auth required).
 * In production, you'd gate this behind admin auth or a signup flow.
 */
export async function POST(req: NextRequest) {
  const requestId = generateRequestId();

  try {
    const body = await req.json();
    const { name } = createKeySchema.parse(body);

    const key = `lp_${randomBytes(24).toString("hex")}`;

    const apiKey = await prisma.apiKey.create({
      data: { key, name },
    });

    return NextResponse.json(
      {
        data: {
          id: apiKey.id,
          key: apiKey.key,
          name: apiKey.name,
          createdAt: apiKey.createdAt,
          message: "Store this key securely — it won't be shown again.",
        },
      },
      {
        status: 201,
        headers: { "x-request-id": requestId },
      }
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid request",
            details: { errors: err.errors },
            requestId,
          },
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to create API key",
          requestId,
        },
      },
      { status: 500 }
    );
  }
}
