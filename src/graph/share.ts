// Sharing a Term: the native share sheet where there is one, otherwise the clipboard.

/** The address of a Term's page: `href` (a site path, as built into the data) on the origin of the page the reader is on. */
export function termPageUrl(pageUrl: string, href: string): string {
  return new URL(href, pageUrl).toString();
}

export interface ClipboardEnv {
  writeText?(text: string): Promise<void>;
  /** Last resort for contexts without the async Clipboard API; returns whether it copied. */
  legacyCopy?(text: string): boolean;
}

export interface ShareEnv extends ClipboardEnv {
  share?(data: { url: string; title: string }): Promise<void>;
}

/** Puts `text` on the clipboard. Returns whether it worked. */
export async function copyText(text: string, env: ClipboardEnv): Promise<boolean> {
  if (env.writeText) {
    try {
      await env.writeText(text);
      return true;
    } catch {
      // Denied (permissions, no focus, insecure context): try the legacy way below.
    }
  }
  try {
    return env.legacyCopy?.(text) ?? false;
  } catch {
    return false;
  }
}

export type ShareResult = "shared" | "dismissed" | "copied" | "failed";

/** Shares `url` with the native sheet; copies it when there is no sheet or sharing fails. */
export async function shareLink(data: { url: string; title: string }, env: ShareEnv): Promise<ShareResult> {
  if (env.share) {
    try {
      await env.share(data);
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "dismissed";
    }
  }
  return (await copyText(data.url, env)) ? "copied" : "failed";
}

function legacyCopy(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
  }
}

/** The browser's share and clipboard, as an environment for `shareLink` and `copyText`. */
export function browserShareEnv(): ShareEnv {
  const env: ShareEnv = { legacyCopy };
  if (typeof navigator.share === "function") env.share = (data) => navigator.share(data);
  if (navigator.clipboard?.writeText) env.writeText = (text) => navigator.clipboard.writeText(text);
  return env;
}
