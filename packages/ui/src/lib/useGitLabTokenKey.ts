import { useEffect, useState } from "react";
import { GITLAB_TOKEN_STORAGE_KEY, GITLAB_WRITE_TOKEN_STORAGE_KEY, subscribeGitLabToken } from "./gitlabToken";

/** A number that changes whenever a stored GitLab token is set, removed or changed by another tab. */
export function useGitLabTokenKey(): number {
  const [key, setKey] = useState(0);
  useEffect(() => {
    const bump = () => setKey((value) => value + 1);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === GITLAB_TOKEN_STORAGE_KEY || event.key === GITLAB_WRITE_TOKEN_STORAGE_KEY) bump();
    };
    window.addEventListener("storage", onStorage);
    const unsubscribe = subscribeGitLabToken(bump);
    return () => {
      window.removeEventListener("storage", onStorage);
      unsubscribe();
    };
  }, []);
  return key;
}
