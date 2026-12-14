const KEY_STORE = "clinic.apiKey";

export function getKey() {
  try {
    return localStorage.getItem(KEY_STORE) || "";
  } catch {
    return "";
  }
}

export function setKey(v) {
  try {
    localStorage.setItem(KEY_STORE, v);
  } catch {
    /* ignore quota / private mode */
  }
}

/** fetch wrapper: adds the key, parses JSON, throws {status, message} */
export async function api(path, opts = {}) {
  const headers = { "X-API-Key": getKey(), ...(opts.headers || {}) };
  if (opts.body) headers["Content-Type"] = "application/json";
  const res = await fetch(path, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    let message = data.error || res.statusText;
    if (res.status === 401) {
      message =
        "API key missing or wrong. Enter it at the top and press Save key.";
    }
    if (res.status === 429) {
      message += ` (retry in ${res.headers.get("Retry-After")}s)`;
    }
    throw { status: res.status, message };
  }
  return data;
}
