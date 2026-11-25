import { useEffect, useState } from "react";
import { resolveTermLinks } from "./markdown.ts";
import { browserShareEnv, copyText, shareLink, termPageUrl } from "./share.ts";
import { sounds } from "./sounds.ts";
import type { GraphData, PanelTerm } from "./types.ts";

/** Share and "copy as Markdown" for the open Term, with a polite status line for what happened. */
export function TermActions({ ui, term, pageHrefOf }: { ui: GraphData["ui"]; term: PanelTerm; pageHrefOf(slug: string): string }) {
  const [status, setStatus] = useState("");

  // A status belongs to the Term it was about.
  useEffect(() => setStatus(""), [term.slug]);

  const share = async () => {
    const result = await shareLink({ url: termPageUrl(location.href, term.pageHref), title: term.name }, browserShareEnv());
    if (result === "copied") sounds.play("copied");
    setStatus(result === "copied" ? ui.linkCopied : result === "failed" ? ui.copyFailed : "");
  };

  const copyMarkdown = async () => {
    const termUrl = (slug: string) => termPageUrl(location.href, pageHrefOf(slug));
    const copied = await copyText(resolveTermLinks(term.markdown, termUrl), browserShareEnv());
    if (copied) sounds.play("copied");
    setStatus(copied ? ui.markdownCopied : ui.copyFailed);
  };

  return (
    <div className="panel-share">
      <button type="button" onClick={share}>
        {ui.share}
      </button>
      <button type="button" onClick={copyMarkdown}>
        {ui.copyMarkdown}
      </button>
      <p className="panel-status" role="status">
        {status}
      </p>
    </div>
  );
}
