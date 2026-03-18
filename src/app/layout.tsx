export const metadata = {
  title: "LinkPulse API",
  description: "URL shortener & analytics API",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
