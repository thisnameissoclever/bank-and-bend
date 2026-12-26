import {commentRoutes} from '../deps';

export async function POST(req: Request) {
  return commentRoutes().blockAuthor(req);
}
