import type {CommentPhotoContentType} from './photo-sanitize.ts';

export type ScreeningPhoto = {
  bytes: Uint8Array;
  contentType: CommentPhotoContentType;
};

export type ScreeningDecision =
  | {status: 'approved'; reason: null}
  | {status: 'held'; reason: string};

export interface CommentScreener {
  screen(input: {text: string; photos: readonly ScreeningPhoto[]}): Promise<ScreeningDecision>;
}

const DEFAULT_MODERATION_ENDPOINT = 'https://api.openai.com/v1/moderations';
const DEFAULT_MODERATION_MODEL = 'omni-moderation-latest';

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function summarizeCategories(categories: Record<string, unknown> | undefined): string {
  if (!categories) return 'Flagged by automated screening.';
  const hits = Object.entries(categories)
    .filter(([, flagged]) => flagged === true)
    .map(([name]) => name);
  return hits.length > 0 ? `Flagged categories: ${hits.join(', ')}.` : 'Flagged by automated screening.';
}

/**
 * Multimodal OpenAI moderation screener matching ADR 0021.
 * Fails closed to `held` whenever the API key is missing, any part is flagged,
 * or the moderation request errors or times out.
 */
export function createOpenAiCommentScreener(options: {
  apiKey?: string;
  endpoint?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
} = {}): CommentScreener {
  const endpoint = options.endpoint ?? DEFAULT_MODERATION_ENDPOINT;
  const model = options.model ?? DEFAULT_MODERATION_MODEL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;

  return {
    async screen({text, photos}) {
      const apiKey = options.apiKey?.trim();
      if (!apiKey) {
        return {status: 'held', reason: 'Automated screening is not configured.'};
      }
      const trimmed = text.trim();
      const input: Array<
        | {type: 'text'; text: string}
        | {type: 'image_url'; image_url: {url: string}}
      > = [];
      if (trimmed.length > 0) {
        input.push({type: 'text', text: trimmed});
      }
      for (const photo of photos) {
        input.push({
          type: 'image_url',
          image_url: {url: `data:${photo.contentType};base64,${toBase64(photo.bytes)}`},
        });
      }
      if (input.length === 0) {
        return {status: 'held', reason: 'Nothing submitted for automated screening.'};
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({model, input}),
          signal: controller.signal,
        });
        if (!res.ok) {
          return {status: 'held', reason: `Screening service returned HTTP ${res.status}.`};
        }
        const payload = await res.json() as {
          results?: Array<{flagged?: boolean; categories?: Record<string, unknown>}>;
        };
        if (!Array.isArray(payload.results) || payload.results.length === 0) {
          return {status: 'held', reason: 'Screening service returned no results.'};
        }
        for (const result of payload.results) {
          if (typeof result?.flagged !== 'boolean') {
            return {status: 'held', reason: 'Screening result was incomplete.'};
          }
          if (result.flagged) {
            return {status: 'held', reason: summarizeCategories(result.categories)};
          }
        }
        return {status: 'approved', reason: null};
      } catch {
        return {status: 'held', reason: 'Screening service could not be reached.'};
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export function getConfiguredCommentScreener(): CommentScreener {
  return createOpenAiCommentScreener({apiKey: process.env.OPENAI_API_KEY});
}
