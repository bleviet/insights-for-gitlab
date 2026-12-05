import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearGitLabToken,
  clearGitLabWriteToken,
  getGitLabToken,
  getGitLabWriteToken,
  getSavedGitLabWriteToken,
  GITLAB_TOKEN_STORAGE_KEY,
  GITLAB_WRITE_TOKEN_STORAGE_KEY,
  setGitLabToken,
  setGitLabWriteToken,
  subscribeGitLabToken,
} from "../gitlabToken";

beforeEach(() => localStorage.clear());

describe("the stored GitLab tokens", () => {
  it("keeps the read token under the key the single token always used", () => {
    expect(GITLAB_TOKEN_STORAGE_KEY).toBe("insights_gitlab_token");
    localStorage.setItem("insights_gitlab_token", "glpat-old");
    expect(getGitLabToken()).toBe("glpat-old");
    expect(getGitLabWriteToken()).toBe("glpat-old");
    expect(getSavedGitLabWriteToken()).toBeNull();
  });

  it("stores the write token under its own key, apart from the read token", () => {
    setGitLabToken("glpat-r");
    setGitLabWriteToken("glpat-w");
    expect(localStorage.getItem(GITLAB_WRITE_TOKEN_STORAGE_KEY)).toBe("glpat-w");
    expect(getGitLabToken()).toBe("glpat-r");
    expect(getSavedGitLabWriteToken()).toBe("glpat-w");
  });

  it("writes with the write token, falling back to the read token, and to none", () => {
    expect(getGitLabWriteToken()).toBeNull();
    setGitLabToken("glpat-r");
    expect(getGitLabWriteToken()).toBe("glpat-r");
    setGitLabWriteToken("glpat-w");
    expect(getGitLabWriteToken()).toBe("glpat-w");
    clearGitLabWriteToken();
    expect(getGitLabWriteToken()).toBe("glpat-r");
    expect(getGitLabToken()).toBe("glpat-r");
  });

  it("clears the read token without touching the write token", () => {
    setGitLabToken("glpat-r");
    setGitLabWriteToken("glpat-w");
    clearGitLabToken();
    expect(getGitLabToken()).toBeNull();
    expect(getSavedGitLabWriteToken()).toBe("glpat-w");
  });

  it("notifies the subscribers when either token is set or cleared", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeGitLabToken(listener);
    setGitLabToken("a");
    setGitLabWriteToken("b");
    clearGitLabWriteToken();
    clearGitLabToken();
    expect(listener).toHaveBeenCalledTimes(4);
    unsubscribe();
    setGitLabWriteToken("c");
    expect(listener).toHaveBeenCalledTimes(4);
  });
});
