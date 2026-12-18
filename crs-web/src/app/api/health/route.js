export async function GET() {
  try {
    const upstream = await fetch(new URL('/health', process.env.API_URL || 'http://localhost:3000'), {
      cache: 'no-store', signal: AbortSignal.timeout(3000),
    });
    if (upstream.ok) return Response.json({ status: 'up' });
  } catch {
    // A refused connection or a timeout means the upstream is unavailable.
  }
  return Response.json({ status: 'down' }, { status: 503 });
}
