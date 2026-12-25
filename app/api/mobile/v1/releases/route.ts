// Set versions only after the corresponding native release is publicly available.
const policy = {
  schemaVersion: 1,
  platforms: {
    android: { latest: null, minimum: null },
    ios: { latest: null, minimum: null, appStoreId: null },
  },
};

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(policy, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
