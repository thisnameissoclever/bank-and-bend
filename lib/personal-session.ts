export function pendingPreferencesKey(owner: string) {
 return 'bank-bend-pending-v2:' + encodeURIComponent(owner);
}

export async function postPersonal(owner: string, body: unknown, check: (response: Response, owner: string) => void, keepalive = false) {
 const response = await fetch('/api/me', {method:'POST', keepalive, headers:{'Content-Type':'application/json', 'X-Confirmed-Account':owner}, body:JSON.stringify(body)});
 check(response, owner);
 return response;
}

export function personalWriteState(status: number, owner: string, current: string | null | undefined, invalid: boolean) {
 if (status === 401 || status === 412) return 'invalidate';
 if (invalid || current !== owner) return 'stale';
 return 'current';
}
