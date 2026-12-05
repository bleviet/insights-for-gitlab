import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, clearGitLabCache, fetchGitLabUser } from "../lib/api";
import {
  clearGitLabToken,
  clearGitLabWriteToken,
  getGitLabToken,
  getSavedGitLabWriteToken,
  setGitLabToken,
  setGitLabWriteToken,
} from "../lib/gitlabToken";
import type { GitLabUser } from "../lib/types";

export interface GitLabAccount {
  /** The read-only token. */
  token: string | null;
  /** A read-write token is saved. */
  hasWriteToken: boolean;
  user: GitLabUser | null;
  /** The scopes GitLab reports for the token that writes (the read-write one if saved); null when unknown. */
  scopes: string[] | null;
  canWrite: boolean;
  usingDefault: boolean;
  /**
   * Checks the tokens with GitLab and saves them. `token` null keeps the saved read-only token; `writeToken`
   * undefined keeps the saved read-write token and null removes it. Throws, saving nothing, when GitLab
   * refuses a token or the read-write token belongs to another user.
   */
  connect: (token: string | null, writeToken?: string | null) => Promise<void>;
  disconnect: () => void;
}

export function useGitLabAccount(serverWriteEnabled: boolean): GitLabAccount {
  const [token, setToken] = useState<string | null>(getGitLabToken);
  const [hasWriteToken, setHasWriteToken] = useState(() => getSavedGitLabWriteToken() !== null);
  const [user, setUser] = useState<GitLabUser | null>(null);
  const [scopes, setScopes] = useState<string[] | null>(null);
  const usingDefault = !token && serverWriteEnabled;

  useEffect(() => {
    const stored = getGitLabToken();
    const storedWrite = getSavedGitLabWriteToken();
    if (!stored && !serverWriteEnabled) return;
    let cancelled = false;
    if (storedWrite) {
      fetchGitLabUser(storedWrite)
        .then((profile) => {
          if (!cancelled && getSavedGitLabWriteToken() === storedWrite) setScopes(profile.scopes ?? null);
        })
        .catch((err: unknown) => {
          if (!cancelled && err instanceof ApiError && err.status === 401 && getSavedGitLabWriteToken() === storedWrite) {
            clearGitLabWriteToken();
            setHasWriteToken(false);
          }
        });
    }
    fetchGitLabUser(stored)
      .then((profile) => {
        if (!cancelled && getGitLabToken() === stored) {
          setUser(profile);
          if (!storedWrite) setScopes(profile.scopes ?? null);
        }
      })
      .catch((err: unknown) => {
        if (
          !cancelled &&
          stored &&
          err instanceof ApiError &&
          err.status === 401 &&
          getGitLabToken() === stored
        ) {
          // The read-write token goes with it: writing as a user whose reading was refused would mix identities.
          clearGitLabToken();
          clearGitLabWriteToken();
          setHasWriteToken(false);
          setToken(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, hasWriteToken, serverWriteEnabled]);

  const connect = useCallback(async (nextToken: string | null, nextWriteToken?: string | null) => {
    clearGitLabCache();
    const readToken = nextToken ?? getGitLabToken();
    if (!readToken) throw new Error("Enter the read-only token too: it is required, the read-write one is optional.");
    let profile;
    try {
      profile = await fetchGitLabUser(readToken);
    } catch (err) {
      throw new Error(`Read-only token: ${err instanceof Error ? err.message : "GitLab did not accept it"}`);
    }
    const writeToken = nextWriteToken === undefined ? getSavedGitLabWriteToken() : nextWriteToken;
    let writeProfile = null;
    if (writeToken !== null) {
      try {
        writeProfile = await fetchGitLabUser(writeToken);
      } catch (err) {
        throw new Error(`Read-write token: ${err instanceof Error ? err.message : "GitLab did not accept it"}`);
      }
      if (writeProfile.username !== profile.username) {
        throw new Error("The read-write token belongs to another GitLab user than the read-only token.");
      }
    }
    setGitLabToken(readToken);
    if (writeToken === null) clearGitLabWriteToken();
    else setGitLabWriteToken(writeToken);
    setToken(readToken);
    setHasWriteToken(writeToken !== null);
    setUser(profile);
    setScopes((writeProfile ?? profile).scopes ?? null);
  }, []);

  const disconnect = useCallback(() => {
    clearGitLabCache();
    clearGitLabToken();
    clearGitLabWriteToken();
    setToken(null);
    setHasWriteToken(false);
    setUser(null);
    setScopes(null);
  }, []);

  return { token, hasWriteToken, user, scopes, canWrite: Boolean(token || serverWriteEnabled), usingDefault, connect, disconnect };
}

const DRAWER_HINT = (
  <>
    Comment and change labels as yourself with personal access tokens: a read-only one (<code>read_api</code>) and a
    read-write one (<code>api</code>). They stay in this browser.
  </>
);

/** `hint` says what the token is for; it defaults to the issue drawer's wording. */
export function ConnectForm({
  account,
  onCancel,
  hint = DRAWER_HINT,
  title = "Connect GitLab account",
  submitLabel = "Connect",
}: {
  account: GitLabAccount;
  onCancel?: () => void;
  hint?: ReactNode;
  title?: string;
  submitLabel?: string;
}) {
  const readId = useId();
  const writeId = useId();
  const titleId = useId();
  const [readValue, setReadValue] = useState("");
  const [writeValue, setWriteValue] = useState("");
  /** "Remove" was chosen for the saved read-write token; Save applies it. */
  const [removeWrite, setRemoveWrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const readTyped = readValue.trim();
  const writeTyped = writeValue.trim();
  const changed = readTyped !== "" || writeTyped !== "" || removeWrite;
  const canSubmit = !busy && changed;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await account.connect(readTyped || null, writeTyped || (removeWrite ? null : undefined));
      setReadValue("");
      setWriteValue("");
      setRemoveWrite(false);
      onCancel?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect to GitLab");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="issue-drawer-connect" aria-labelledby={titleId} onSubmit={(e) => void handleSubmit(e)}>
      <span id={titleId} className="issue-drawer-connect-title">
        {title}
      </span>
      <p className="issue-drawer-dim">{hint}</p>
      <label htmlFor={readId}>
        Read only (<code>read_api</code>)
      </label>
      <input
        id={readId}
        type="password"
        className="issue-drawer-input"
        autoComplete="off"
        placeholder={account.token ? "Token saved; leave empty to keep it" : "Personal access token"}
        aria-describedby={`${readId}-hint`}
        aria-required={account.token === null}
        value={readValue}
        onChange={(e) => setReadValue(e.target.value)}
      />
      <p id={`${readId}-hint`} className="issue-drawer-dim">
        Reads your issues, merge requests and to-dos.
      </p>
      <label htmlFor={writeId}>
        Read-write (<code>api</code>)
      </label>
      <div className="issue-drawer-row">
        <input
          id={writeId}
          type="password"
          className="issue-drawer-input"
          autoComplete="off"
          placeholder={
            removeWrite
              ? "Will be removed on Save"
              : account.hasWriteToken
                ? "Token saved; leave empty to keep it"
                : "Personal access token (optional)"
          }
          aria-describedby={`${writeId}-hint`}
          value={writeValue}
          onChange={(e) => setWriteValue(e.target.value)}
        />
        {account.hasWriteToken && (
          <button
            type="button"
            className="issue-drawer-link"
            onClick={() => setRemoveWrite((remove) => !remove)}
            disabled={busy}
            aria-label={removeWrite ? "Keep the saved read-write token" : "Remove the saved read-write token"}
          >
            {removeWrite ? "Keep" : "Remove"}
          </button>
        )}
      </div>
      <p id={`${writeId}-hint`} className="issue-drawer-dim">
        Needed to comment, edit and create issues. Leave empty to only read.
      </p>
      <div className="issue-drawer-row">
        <button type="submit" className="insights-btn-secondary" disabled={!canSubmit}>
          {busy ? "Connecting..." : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="issue-drawer-link" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
      {error && (
        <span className="issue-drawer-error" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}

/**
 * The token form of a list of the user's own items (`what`: "to-dos", "merge requests"), shown when GitLab does not
 * know the user of this browser. `hint` says what the token is for.
 */
export function ConnectPrompt({ what, rejected = false, hint }: { what: string; rejected?: boolean; hint: ReactNode }) {
  const account = useGitLabAccount(false);
  return (
    <div className="list-connect">
      <p className="issue-drawer-dim" role="status">
        {rejected
          ? `GitLab did not accept the saved token. Connect again to see your ${what}.`
          : `Connect your GitLab account to see your ${what}.`}
      </p>
      <ConnectForm account={account} hint={hint} />
    </div>
  );
}
