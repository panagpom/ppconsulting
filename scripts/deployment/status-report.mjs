export const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) ? value : undefined;
export const uuid = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value) ? value : undefined;

export function check(key, scope, status, message, details = {}) {
  return {key, scope, status, message, ...details};
}

export function nextAction(checks) {
  return checks.find(item => item.status === 'needs_action' && item.action)?.action
    ?? checks.find(item => item.status === 'unverified' && item.action)?.action
    ?? 'No actionable gaps were found in the checks performed.';
}

export async function request(fetch, url, init = {}) {
  return fetch(url, {...init, redirect:'manual', signal:AbortSignal.timeout(8000)});
}

export async function boundedText(response) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 1_048_576) throw Error('Response exceeds size limit');
      text += decoder.decode(value, {stream:true});
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
