import {commentRoutes} from './deps';

export async function GET(req: Request) {
  return commentRoutes().listComments(req);
}

export async function POST(req: Request) {
  return commentRoutes().postComment(req);
}
