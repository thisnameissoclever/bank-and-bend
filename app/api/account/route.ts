import {getVerifiedAuthUserId} from '../../../lib/auth/server';
import {getConfiguredPhotoStorage} from '../../../lib/comment-photo-storage';
import {getDatabase} from '../../../lib/database';
import {accountDeletionHandler,deleteAccount} from '../../../lib/account-deletion';

export const DELETE=accountDeletionHandler(
 getVerifiedAuthUserId,
 id=>deleteAccount(getDatabase(),id,getConfiguredPhotoStorage()),
);
