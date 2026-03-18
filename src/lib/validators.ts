import { z } from "zod";

export const createUrlSchema = z.object({
  url: z
    .string()
    .url("Must be a valid URL")
    .max(2048, "URL must be under 2048 characters"),
  customCode: z
    .string()
    .min(3, "Custom code must be 3-20 characters")
    .max(20, "Custom code must be 3-20 characters")
    .regex(/^[a-zA-Z0-9_-]+$/, "Only alphanumeric characters, hyphens, and underscores")
    .optional(),
  expiresIn: z
    .number()
    .int()
    .min(3600, "Minimum expiry is 1 hour (3600 seconds)")
    .max(31536000, "Maximum expiry is 1 year")
    .optional(),
  maxClicks: z.number().int().min(1).max(1_000_000).optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const analyticsQuerySchema = z.object({
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateUrlInput = z.infer<typeof createUrlSchema>;
export type PaginationInput = z.infer<typeof paginationSchema>;
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
