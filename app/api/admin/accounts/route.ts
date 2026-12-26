import {adminRoutes} from '../deps';

export async function GET(req: Request) {
  return adminRoutes().listAccounts(req);
}

export async function POST(req: Request) {
  return adminRoutes().updateAccount(req);
}
