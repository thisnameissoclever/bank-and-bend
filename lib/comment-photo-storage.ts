import {createClient} from '@supabase/supabase-js';
import type {CommentPhotoContentType} from './photo-sanitize.ts';
import {MAX_COMMENT_PHOTO_BYTES} from './photo-sanitize.ts';

export const COMMENT_PHOTOS_BUCKET = 'comment-photos';

export interface CommentPhotoStorage {
  readonly bucket: string;
  readonly isPublic: false;
  put(key: string, bytes: Uint8Array, contentType: CommentPhotoContentType): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  remove(keys: readonly string[]): Promise<void>;
}

/** In-memory private object store for PGlite tests and isolated loopback runs. */
export function createMemoryPhotoStorage(bucket = COMMENT_PHOTOS_BUCKET): CommentPhotoStorage {
  const objects = new Map<string, Uint8Array>();
  return {
    bucket,
    isPublic: false,
    async put(key, bytes) {
      objects.set(key, new Uint8Array(bytes));
    },
    async get(key) {
      const value = objects.get(key);
      return value ? new Uint8Array(value) : null;
    },
    async remove(keys) {
      for (const key of keys) objects.delete(key);
    },
  };
}

/** Server-only private Supabase Storage client; never creates or exposes public URLs. */
export function createSupabasePhotoStorage(options: {
  supabaseUrl: string;
  secretKey: string;
  bucket?: string;
}): CommentPhotoStorage {
  const bucket = options.bucket ?? COMMENT_PHOTOS_BUCKET;
  const client = createClient(options.supabaseUrl, options.secretKey, {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
  });
  let bucketChecked: Promise<void> | null = null;

  async function ensurePrivateBucket(): Promise<void> {
    if (!bucketChecked) {
      bucketChecked = (async () => {
        const {data, error} = await client.storage.getBucket(bucket);
        if (!error && data) {
          if (data.public) {
            throw new Error(`Storage bucket "${bucket}" must stay private.`);
          }
          return;
        }
        const created = await client.storage.createBucket(bucket, {
          public: false,
          fileSizeLimit: MAX_COMMENT_PHOTO_BYTES,
          allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        });
        if (created.error && !/already exists/i.test(created.error.message)) {
          throw created.error;
        }
      })().catch(error => {
        bucketChecked = null;
        throw error;
      });
    }
    return bucketChecked;
  }

  return {
    bucket,
    isPublic: false,
    async put(key, bytes, contentType) {
      await ensurePrivateBucket();
      const {error} = await client.storage.from(bucket).upload(key, bytes, {
        contentType,
        upsert: false,
      });
      if (error) throw new Error(`Photo upload failed: ${error.message}`);
    },
    async get(key) {
      await ensurePrivateBucket();
      const {data, error} = await client.storage.from(bucket).download(key);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async remove(keys) {
      if (keys.length === 0) return;
      await ensurePrivateBucket();
      const {error} = await client.storage.from(bucket).remove([...keys]);
      if (error) throw new Error(`Photo removal failed: ${error.message}`);
    },
  };
}

let cachedStorage: CommentPhotoStorage | undefined;

export function getConfiguredPhotoStorage(): CommentPhotoStorage | null {
  if (cachedStorage) return cachedStorage;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) return null;
  cachedStorage = createSupabasePhotoStorage({supabaseUrl, secretKey});
  return cachedStorage;
}
