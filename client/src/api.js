const TOKEN = 'staffsync_token';
export const getToken = () => localStorage.getItem(TOKEN);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN));

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(getToken() && { Authorization: `Bearer ${getToken()}` }),
    },
    body: body && JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const isJson = res.headers.get('content-type')?.includes('json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    if (res.status === 401 && getToken()) {
      setToken(null);
      location.assign('/login');
    }
    throw new Error(data?.message || 'Request failed');
  }
  return data;
}
