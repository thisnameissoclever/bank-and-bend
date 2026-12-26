import {commentRoutes} from '../../deps';

export async function POST(req: Request, context: {params: Promise<{id: string}>}) {
  const {id} = await context.params;
  return commentRoutes().submitReport(req, id);
}
