import {commentRoutes} from '../deps';

export async function PATCH(req: Request, context: {params: Promise<{id: string}>}) {
  const {id} = await context.params;
  return commentRoutes().patchComment(req, id);
}

export async function DELETE(req: Request, context: {params: Promise<{id: string}>}) {
  const {id} = await context.params;
  return commentRoutes().removeComment(req, id);
}
