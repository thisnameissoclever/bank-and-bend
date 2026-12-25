const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_TOKEN_PATTERN = /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,128}\]$/;
const MAX_BATCH = 100;

export type ExpoPushMessage = {
  to: string;
  title?: string;
  body?: string;
  sound?: 'default';
  channelId?: string;
  priority?: 'default' | 'normal' | 'high';
  _contentAvailable?: boolean;
  data?: Record<string, unknown>;
};

export type ExpoPushBatchResult = {
  sent: number;
  goneTokens: string[];
  failed: number;
};

export function isValidExpoPushToken(token: unknown): token is string {
  return typeof token === 'string' && EXPO_TOKEN_PATTERN.test(token.trim());
}

export async function sendExpoPushMessages(
  messages: readonly ExpoPushMessage[],
  options?: {fetcher?: typeof fetch; url?: string; timeoutMs?: number},
): Promise<ExpoPushBatchResult> {
  const valid = messages.filter((message) => isValidExpoPushToken(message.to));
  const result: ExpoPushBatchResult = {sent: 0, goneTokens: [], failed: messages.length - valid.length};
  if (valid.length === 0) return result;
  const fetcher = options?.fetcher ?? globalThis.fetch;
  const endpoint = options?.url ?? EXPO_PUSH_URL;
  const timeoutMs = options?.timeoutMs ?? 10000;

  for (let i = 0; i < valid.length; i += MAX_BATCH) {
    const chunk = valid.slice(i, i + MAX_BATCH);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        result.failed += chunk.length;
        continue;
      }
      const parsed = (await response.json()) as {
        data?: Array<{status?: string; details?: {error?: string}}>;
      };
      const tickets = Array.isArray(parsed?.data) ? parsed.data : [];
      for (let j = 0; j < chunk.length; j++) {
        const ticket = tickets[j];
        if (ticket?.status === 'ok') {
          result.sent++;
        } else if (ticket?.details?.error === 'DeviceNotRegistered') {
          result.goneTokens.push(chunk[j].to);
        } else {
          result.failed++;
        }
      }
    } catch {
      result.failed += chunk.length;
    } finally {
      clearTimeout(timer);
    }
  }
  return result;
}
