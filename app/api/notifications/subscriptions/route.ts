import {notificationRoutes} from '../deps';

export async function POST(req: Request) {
  return notificationRoutes().postSubscription(req);
}

export async function DELETE(req: Request) {
  return notificationRoutes().deleteSubscription(req);
}
