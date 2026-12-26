import {adminRoutes} from './deps';

export async function GET(req: Request) {
  return adminRoutes().getOverview(req);
}
