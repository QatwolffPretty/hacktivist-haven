// Liveness only. Never expose configuration, credentials, user information,
// database internals or claim that dependencies are ready.
export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json({ status: 'ok', check: 'application-liveness' }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
