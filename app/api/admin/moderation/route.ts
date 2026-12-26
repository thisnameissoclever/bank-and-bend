import {adminRoutes} from '../deps';

export async function POST(req: Request) {
  return adminRoutes().moderate(req);
}
