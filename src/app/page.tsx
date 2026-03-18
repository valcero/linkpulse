export default function Home() {
  return (
    <main
      style={{
        fontFamily: "system-ui, -apple-system, sans-serif",
        maxWidth: 720,
        margin: "80px auto",
        padding: "0 24px",
        color: "#e0e0e0",
        background: "#0a0a0a",
        minHeight: "100vh",
      }}
    >
      <h1 style={{ fontSize: 32, fontWeight: 700, marginBottom: 8 }}>
        LinkPulse API
      </h1>
      <p style={{ color: "#888", fontSize: 16, marginBottom: 40 }}>
        URL shortener &amp; analytics — rate limited, cached, observable.
      </p>

      <section style={{ marginBottom: 40 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 16 }}>
          Quick Start
        </h2>
        <div style={{ background: "#111", borderRadius: 8, padding: 20, fontSize: 14 }}>
          <pre style={{ margin: 0, whiteSpace: "pre-wrap", color: "#ccc" }}>
{`# 1. Get an API key
curl -X POST /api/v1/keys \\
  -H "Content-Type: application/json" \\
  -d '{"name": "my-app"}'

# 2. Shorten a URL
curl -X POST /api/v1/urls \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_KEY" \\
  -d '{"url": "https://example.com"}'

# 3. Visit /r/{code} to be redirected

# 4. View analytics
curl /api/v1/urls/{id}/stats \\
  -H "x-api-key: YOUR_KEY"`}
          </pre>
        </div>
      </section>

      <section style={{ marginBottom: 40 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 16 }}>
          API Endpoints
        </h2>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 14,
          }}
        >
          <thead>
            <tr style={{ borderBottom: "1px solid #333" }}>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Method</th>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Path</th>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Description</th>
            </tr>
          </thead>
          <tbody style={{ color: "#aaa" }}>
            {[
              ["POST", "/api/v1/keys", "Create API key"],
              ["POST", "/api/v1/urls", "Shorten a URL"],
              ["GET", "/api/v1/urls", "List your URLs (paginated)"],
              ["GET", "/api/v1/urls/:id", "Get URL details"],
              ["DELETE", "/api/v1/urls/:id", "Delete a URL"],
              ["GET", "/api/v1/urls/:id/stats", "Analytics for a URL"],
              ["GET", "/r/:code", "Redirect to original URL"],
              ["GET", "/api/v1/health", "Health check"],
            ].map(([method, path, desc]) => (
              <tr key={path} style={{ borderBottom: "1px solid #1a1a1a" }}>
                <td style={{ padding: "8px 12px" }}>
                  <code
                    style={{
                      background: "#1a1a1a",
                      padding: "2px 6px",
                      borderRadius: 4,
                      fontSize: 13,
                    }}
                  >
                    {method}
                  </code>
                </td>
                <td style={{ padding: "8px 12px" }}>
                  <code style={{ color: "#6ec6ff" }}>{path}</code>
                </td>
                <td style={{ padding: "8px 12px" }}>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 16 }}>
          Features
        </h2>
        <ul style={{ lineHeight: 2, color: "#aaa", paddingLeft: 20 }}>
          <li>Token-bucket rate limiting (60 req/min per API key)</li>
          <li>In-memory LRU cache with TTL</li>
          <li>Background analytics aggregation (Vercel Cron)</li>
          <li>Structured logging with request tracing (pino)</li>
          <li>Idempotent URL creation</li>
          <li>IP hashing for privacy-respecting analytics</li>
          <li>Link expiry &amp; click limits</li>
          <li>Paginated API responses</li>
          <li>Versioned API (v1)</li>
        </ul>
      </section>

      <footer style={{ marginTop: 60, paddingTop: 20, borderTop: "1px solid #222", color: "#555", fontSize: 13 }}>
        Built with Next.js, Prisma, PostgreSQL (Neon)
      </footer>
    </main>
  );
}
