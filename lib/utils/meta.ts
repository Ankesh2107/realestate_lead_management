/** The token goes in a header, not in the address, so it can't end up in logs. */
export async function postToMeta(path: string, token: string, body: unknown): Promise<void> {
  const response = await fetch(`https://graph.facebook.com/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Meta answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
}
