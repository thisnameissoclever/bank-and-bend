'use client';
import { stringFromBase64URL } from '@supabase/ssr';
import { authConfiguration } from './configuration.ts';

type CookieDocument = Pick<Document, 'cookie'>;
type CapturedSession = { token: string; cookies: Record<string, string>; key: string; globalAcknowledged?: boolean };

function authCookies(doc: CookieDocument, key: string): Record<string, string> {
    const result: Record<string, string> = {};
    for (const cookie of doc.cookie.split(';')) {
        const part = cookie.trimStart();
        const split = part.indexOf('=');
        if (split < 0) continue;
        const name = part.slice(0, split);
        if (name !== key && !(name.startsWith(`${key}.`) && /^\d+$/.test(name.slice(key.length + 1)))) continue;
        if (name in result) throw new Error('Ambiguous session cookie');
        result[name] = part.slice(split + 1);
    }
    return result;
}
function sameCookies(a: Record<string, string>, b: Record<string, string>) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
}

/** Capture the actual SSR cookie, then verify its token with the provider. */
export async function captureConfirmedSession(userId: string, doc: CookieDocument = document): Promise<CapturedSession> {
    const { url, publishableKey } = authConfiguration();
    const key = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
    const cookies = authCookies(doc, key);
    const names = Object.keys(cookies);
    let value: string;
    if (names.length === 1 && names[0] === key) value = cookies[key];
    else {
        const chunks = names.sort((a, b) => Number(a.slice(key.length + 1)) - Number(b.slice(key.length + 1)));
        if (!chunks.length || chunks.some((name, index) => name !== `${key}.${index}`)) throw new Error('Invalid session');
        value = chunks.map(name => cookies[name]).join('');
    }
    const encoded = decodeURIComponent(value);
    const json = encoded.startsWith('base64-')
        ? stringFromBase64URL(encoded.slice(7))
        : encoded;
    const token: unknown = JSON.parse(json).access_token;
    if (typeof token !== 'string' || !token) throw new Error('Invalid session');
    const response = await fetch(`${url}/auth/v1/user`, { headers: { apikey: publishableKey, Authorization: `Bearer ${token}` }, credentials: 'omit', redirect: 'error' });
    if (!response.ok || (await response.json()).id !== userId) throw new Error('Account changed');
    return { token, cookies, key };
}

export async function updateCapturedPassword(session: CapturedSession, password: string) {
    const { url, publishableKey } = authConfiguration();
    const response = await fetch(`${url}/auth/v1/user`, { method: 'PUT', headers: { apikey: publishableKey, Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' }, credentials: 'omit', redirect: 'error', body: JSON.stringify({ password }) });
    if (!response.ok) throw new Error('Password update failed');
}

/** Never remove a replacement session or any PKCE verifier cookies. */
export async function clearCapturedSession(session: CapturedSession, doc: CookieDocument = document, scope: 'local' | 'global' = 'local') {
    const { url, publishableKey } = authConfiguration();
    try {
        if (!(scope === 'global' && session.globalAcknowledged)) {
            const response = await fetch(`${url}/auth/v1/logout?scope=${scope}`, { method: 'POST', headers: { apikey: publishableKey, Authorization: `Bearer ${session.token}` }, credentials: 'omit', redirect: 'error' });
            if (scope === 'global' && !response.ok) throw new Error('Sign-out failed');
            if (scope === 'global') session.globalAcknowledged = true;
        }
    } catch (error) {
        if (scope === 'global') throw error;
        // Local cleanup remains necessary when the provider is unavailable.
    }
    for (const name of Object.keys(session.cookies)) {
        if (!sameCookies(authCookies(doc, session.key), session.cookies)) return;
        doc.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
        const remaining = authCookies(doc, session.key);
        if (sameCookies(remaining, session.cookies)) throw new Error('Session remains');
        const expected = { ...session.cookies };
        delete expected[name];
        if (!sameCookies(remaining, expected)) return;
        session.cookies = expected;
    }
}
