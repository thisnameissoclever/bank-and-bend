import {getAccountIdentity} from '../../../lib/auth/server';
import {getConfiguredPhotoStorage} from '../../../lib/comment-photo-storage';
import {createCommentRoutes} from '../../../lib/comment-routes';
import {getConfiguredCommentScreener} from '../../../lib/comment-screening';
import {getResearch} from '../../../lib/corpus';
import {getDatabase} from '../../../lib/database';
import {env} from '../../../lib/runtime';

const spotIds = async () => new Set((await getResearch()).spots.map(spot => spot.id));

export function commentRoutes() {
  return createCommentRoutes({
    getDatabase,
    getAccountIdentity,
    getPhotoStorage: getConfiguredPhotoStorage,
    getScreener: getConfiguredCommentScreener,
    spotIds,
    adminUserId: env.AVAILABILITY_EDITOR_ID,
  });
}
