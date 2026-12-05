/** The read-only token (scope `read_api`); the key is the one the single token always used. */
export const GITLAB_TOKEN_STORAGE_KEY = "insights_gitlab_token";
/** The optional read-write token (scope `api`). */
export const GITLAB_WRITE_TOKEN_STORAGE_KEY = "insights_gitlab_write_token";

const listeners = new Set<() => void>();

/** Calls `listener` after this tab stored or removed a token; returns the unsubscriber. */
export function subscribeGitLabToken(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function notify(): void {
  for (const listener of [...listeners]) listener();
}

function load(key: string): string | null {
  try {
    return localStorage.getItem(key) || null;
  } catch {
    return null;
  }
}

function store(key: string, token: string | null): void {
  try {
    if (token === null) localStorage.removeItem(key);
    else localStorage.setItem(key, token);
  } catch {
    // ignore storage restriction
  }
  notify();
}

export function getGitLabToken(): string | null {
  return load(GITLAB_TOKEN_STORAGE_KEY);
}

export function setGitLabToken(token: string): void {
  store(GITLAB_TOKEN_STORAGE_KEY, token);
}

/** Removes the read token only; the write token is `clearGitLabWriteToken`'s. */
export function clearGitLabToken(): void {
  store(GITLAB_TOKEN_STORAGE_KEY, null);
}

/** The write token as saved; null when there is none. */
export function getSavedGitLabWriteToken(): string | null {
  return load(GITLAB_WRITE_TOKEN_STORAGE_KEY);
}

/** The token for calls that change GitLab: the write token, else the read token (which may hold the `api` scope). */
export function getGitLabWriteToken(): string | null {
  return getSavedGitLabWriteToken() ?? getGitLabToken();
}

export function setGitLabWriteToken(token: string): void {
  store(GITLAB_WRITE_TOKEN_STORAGE_KEY, token);
}

export function clearGitLabWriteToken(): void {
  store(GITLAB_WRITE_TOKEN_STORAGE_KEY, null);
}
