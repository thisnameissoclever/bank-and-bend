import {notificationRoutes} from '../deps';

export async function GET(req: Request) {
  return notificationRoutes().getSettings(req);
}

export async function POST(req: Request) {
  return notificationRoutes().postSettings(req);
}
