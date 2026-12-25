export interface SecureSessionBackend {
 getItemAsync(key: string): Promise<string | null>;
 setItemAsync(key: string, value: string): Promise<void>;
 deleteItemAsync(key: string): Promise<void>;
}

type Generation = {id: string; count: number};
type Manifest = {version: 1; active: Generation | null; retired: Generation | null};
const CHUNK_BYTES = 1800;
const MAX_CHUNKS = 128;

function validGeneration(value: unknown): value is Generation {
 if (!value || typeof value !== 'object') return false;
 const item = value as Generation;
 return typeof item.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(item.id)
  && Number.isInteger(item.count) && item.count >= 1 && item.count <= MAX_CHUNKS;
}

function parseManifest(raw: string | null): Manifest | null {
 if (raw === null) return null;
 let value: Manifest;
 try { value = JSON.parse(raw) as Manifest; } catch { throw new Error('Invalid secure session manifest'); }
 if (!value || value.version !== 1 || (value.active !== null && !validGeneration(value.active))
  || (value.retired !== null && !validGeneration(value.retired))
  || (value.active && value.retired && value.active.id === value.retired.id)) {
  throw new Error('Invalid secure session manifest');
 }
 return value;
}

function splitValue(value: string): string[] {
 const chunks: string[] = [];
 let chunk = '';
 let bytes = 0;
 for (const character of value) {
  const code = character.codePointAt(0)!;
  if (code >= 0xd800 && code <= 0xdfff) throw new Error('Invalid secure session text');
  const size = code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
  if (bytes + size > CHUNK_BYTES) { chunks.push(chunk); chunk = ''; bytes = 0; }
  chunk += character;
  bytes += size;
 }
 chunks.push(chunk);
 if (chunks.length > MAX_CHUNKS) throw new Error('Secure session exceeds storage limit');
 return chunks;
}

/** Use one adapter per secure-store namespace and a fresh, unpredictable ID for every write. */
export function createSecureSessionStorage(backend: SecureSessionBackend, randomId: () => string) {
 let queue: Promise<void> = Promise.resolve();
 function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.then(() => undefined, () => undefined);
  return result;
 }
 function names(key: string) {
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(key)) throw new Error('Invalid secure session key');
  const prefix = `bbs.${key.length}.${key}`;
  return {manifest: `${prefix}.manifest`, stage: `${prefix}.stage`, chunk: (id: string, index: number) => `${prefix}.${id}.${index}`};
 }
 async function erase(n: ReturnType<typeof names>, generation: Generation) {
  for (let index = 0; index < generation.count; index++) await backend.deleteItemAsync(n.chunk(generation.id, index));
 }
 async function recover(n: ReturnType<typeof names>): Promise<Manifest | null> {
  let manifest = parseManifest(await backend.getItemAsync(n.manifest));
  const stageRaw = await backend.getItemAsync(n.stage);
  if (stageRaw !== null) {
   let stage: unknown;
   try { stage = JSON.parse(stageRaw); } catch { throw new Error('Invalid secure session staging record'); }
   if (!validGeneration(stage)) throw new Error('Invalid secure session staging record');
   if (manifest?.active?.id !== stage.id) await erase(n, stage);
   await backend.deleteItemAsync(n.stage);
  }
  if (manifest?.retired) {
   await erase(n, manifest.retired);
   manifest = {version: 1, active: manifest.active, retired: null};
   await backend.setItemAsync(n.manifest, JSON.stringify(manifest));
  }
  if (manifest && !manifest.active) {
   await backend.deleteItemAsync(n.manifest);
   return null;
  }
  return manifest;
 }
 async function recoverOrReset(n: ReturnType<typeof names>): Promise<Manifest | null> {
  try { return await recover(n); }
  catch (error) {
   // Strict reads still fail on corrupt metadata, while writes and sign-out clear it so users are never locked out.
   const message = error instanceof Error ? error.message : '';
   if (message !== 'Invalid secure session manifest' && message !== 'Invalid secure session staging record') throw error;
   await backend.deleteItemAsync(n.stage);
   await backend.deleteItemAsync(n.manifest);
   return null;
  }
 }
 return {
  getItem(key: string): Promise<string | null> {
   return serialize(async () => {
    const n = names(key);
    const manifest = await recover(n);
    if (!manifest?.active) return null;
    const chunks: string[] = [];
    for (let index = 0; index < manifest.active.count; index++) {
     const chunk = await backend.getItemAsync(n.chunk(manifest.active.id, index));
     if (chunk === null) throw new Error('Incomplete secure session');
     chunks.push(chunk);
    }
    return chunks.join('');
   });
  },
  setItem(key: string, value: string): Promise<void> {
   return serialize(async () => {
    const n = names(key);
    const chunks = splitValue(value);
    const manifest = await recoverOrReset(n);
    const generation = {id: randomId(), count: chunks.length};
    if (!validGeneration(generation) || generation.id === manifest?.active?.id) throw new Error('Invalid secure session generation');
    await backend.setItemAsync(n.stage, JSON.stringify(generation));
    for (let index = 0; index < chunks.length; index++) await backend.setItemAsync(n.chunk(generation.id, index), chunks[index]);
    await backend.setItemAsync(n.manifest, JSON.stringify({version: 1, active: generation, retired: manifest?.active ?? null} satisfies Manifest));
    await recover(n);
   });
  },
  removeItem(key: string): Promise<void> {
   return serialize(async () => {
    const n = names(key);
    const manifest = await recoverOrReset(n);
    if (!manifest?.active) return;
    await backend.setItemAsync(n.manifest, JSON.stringify({version: 1, active: null, retired: manifest.active} satisfies Manifest));
    await recover(n);
   });
  },
 };
}
