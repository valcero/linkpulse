# LinkPulse — URL Shortener & Analytics API

A production-grade REST API that shortens URLs and tracks click analytics with rate limiting, caching, background jobs, and structured logging.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Client                               │
│              (curl / Postman / frontend)                     │
└──────────────┬──────────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────────┐
│                   API Gateway Layer                          │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────┐ │
│  │ Rate Limiter │ │  Auth (API   │ │ Request ID + Logger  │ │
│  │ (token bucket│ │   key check) │ │  (pino structured)   │ │
│  └──────────────┘ └──────────────┘ └──────────────────────┘ │
└──────────────┬──────────────────────────────────────────────┘
               │
    ┌──────────┼──────────┐
    ▼          ▼          ▼
┌────────┐ ┌────────┐ ┌────────────────┐
│  URLs  │ │Redirect│ │   Analytics    │
│  CRUD  │ │ /r/:id │ │  /stats (GET)  │
└───┬────┘ └───┬────┘ └───────┬────────┘
    │          │              │
    ▼          ▼              ▼
┌──────────────────────────────────────┐
│          In-Memory Cache             │
│    (LRU with TTL, URL lookups)       │
└──────────────┬───────────────────────┘
               │
               ▼
┌──────────────────────────────────────┐
│        PostgreSQL (Neon)             │
│  ┌──────────┐  ┌──────────────────┐  │
│  │short_urls│  │     clicks       │  │
│  │ api_keys │  │  daily_stats     │  │
│  └──────────┘  └──────────────────┘  │
└──────────────────────────────────────┘
               ▲
               │
┌──────────────┴───────────────────────┐
│     Background Aggregation Job       │
│   (Vercel Cron, every 10 minutes)    │
│  clicks → daily_stats rollup         │
└──────────────────────────────────────┘
```

## Technical Highlights

| Concept | Implementation |
|---------|---------------|
| **Rate Limiting** | Token-bucket algorithm, per-API-key, configurable burst/refill |
| **Caching** | In-memory LRU with TTL; cache-control headers on responses |
| **Background Jobs** | Cron-triggered analytics aggregation (clicks → daily rollups) |
| **Structured Logging** | Pino with request IDs for distributed tracing |
| **API Design** | Versioned (`/v1`), paginated, consistent error shapes |
| **Idempotency** | `Idempotency-Key` header on URL creation |
| **Auth** | API key authentication with revocation support |
| **Privacy** | IP hashing (SHA-256, truncated) for analytics |
| **Data Modeling** | Normalized schema with indexes on hot paths |
| **Error Handling** | Typed error classes, standardized JSON error responses |
| **Validation** | Zod schemas for all inputs with descriptive errors |
| **HTTP Best Practices** | Proper status codes, cache-control, retry-after, x-request-id |

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/v1/keys` | No | Create an API key |
| `POST` | `/api/v1/urls` | Yes | Shorten a URL |
| `GET` | `/api/v1/urls` | Yes | List your URLs (paginated) |
| `GET` | `/api/v1/urls/:id` | Yes | Get URL details |
| `DELETE` | `/api/v1/urls/:id` | Yes | Delete a URL |
| `GET` | `/api/v1/urls/:id/stats` | Yes | Analytics for a URL |
| `GET` | `/r/:code` | No | Redirect to original URL |
| `GET` | `/api/v1/health` | No | Health check |

## Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL (or a free [Neon](https://neon.tech) database)

### Local Development

```bash
# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Edit .env with your DATABASE_URL

# Push schema to database
npx prisma db push

# Seed a development API key
npm run db:seed

# Start dev server
npm run dev
```

### Try It

```bash
# Create an API key
curl -s -X POST http://localhost:3000/api/v1/keys \
  -H "Content-Type: application/json" \
  -d '{"name": "test"}' | jq

# Shorten a URL
curl -s -X POST http://localhost:3000/api/v1/urls \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_KEY_HERE" \
  -d '{"url": "https://github.com"}' | jq

# List your URLs
curl -s http://localhost:3000/api/v1/urls?page=1&limit=5 \
  -H "x-api-key: YOUR_KEY_HERE" | jq

# Visit the short URL in a browser: http://localhost:3000/r/{code}

# Check analytics
curl -s http://localhost:3000/api/v1/urls/{id}/stats \
  -H "x-api-key: YOUR_KEY_HERE" | jq

# Trigger analytics aggregation manually
curl http://localhost:3000/api/v1/internal/aggregate

# Health check
curl http://localhost:3000/api/v1/health | jq
```

## Deploy to Vercel

1. Push this repo to GitHub
2. Import it on [vercel.com](https://vercel.com)
3. Create a free PostgreSQL database on [Neon](https://neon.tech)
4. Add environment variables in Vercel:
   - `DATABASE_URL` — your Neon connection string
   - `CRON_SECRET` — any random string (protects the aggregation endpoint)
5. Deploy — Vercel auto-detects Next.js and runs `prisma generate` on build

The `vercel.json` configures a cron job to run analytics aggregation every 10 minutes.

## Project Structure

```
src/
├── app/
│   ├── api/v1/
│   │   ├── health/route.ts        # Health check endpoint
│   │   ├── keys/route.ts          # API key creation
│   │   ├── urls/
│   │   │   ├── route.ts           # Create & list URLs
│   │   │   └── [id]/
│   │   │       ├── route.ts       # Get & delete URL
│   │   │       └── stats/route.ts # Analytics endpoint
│   │   └── internal/
│   │       └── aggregate/route.ts # Background aggregation job
│   ├── r/[code]/route.ts          # Redirect handler
│   ├── layout.tsx
│   └── page.tsx                   # API docs landing page
├── lib/
│   ├── api-handler.ts             # Request middleware (auth, rate limit, logging)
│   ├── cache.ts                   # In-memory LRU cache with TTL
│   ├── db.ts                      # Prisma client singleton
│   ├── errors.ts                  # Typed error classes + error response format
│   ├── id.ts                      # Short code & request ID generation
│   ├── logger.ts                  # Pino structured logger
│   ├── rate-limiter.ts            # Token-bucket rate limiter
│   ├── ua-parser.ts               # Lightweight user-agent parser
│   └── validators.ts              # Zod validation schemas
prisma/
├── schema.prisma                  # Database schema
└── seed.ts                        # Development seeder
```

## License

MIT
