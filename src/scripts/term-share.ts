// Share and "copy as Markdown" on a Term page. The buttons arrive hidden (the page needs no JavaScript);
// this shows them and wires them to the Term page's own address.
import { resolveTermLinks } from "../graph/markdown.ts";
import { browserShareEnv, copyText, shareLink, termPageUrl } from "../graph/share.ts";

const root = document.querySelector<HTMLElement>("[data-term-actions]");
if (root) {
  const { href = "", termsUrl = "", title = "", markdown = "", linkCopied = "", markdownCopied = "", copyFailed = "" } = root.dataset;
  const status = root.querySelector<HTMLElement>("[role=status]");
  const say = (text: string) => {
    if (status) status.textContent = text;
  };

  root.querySelector("[data-action=share]")?.addEventListener("click", async () => {
    const result = await shareLink({ url: termPageUrl(location.href, href), title }, browserShareEnv());
    say(result === "copied" ? linkCopied : result === "failed" ? copyFailed : "");
  });

  root.querySelector("[data-action=copy]")?.addEventListener("click", async () => {
    const termUrl = (slug: string) => termPageUrl(location.href, `${termsUrl}${encodeURIComponent(slug)}/`);
    const copied = await copyText(resolveTermLinks(markdown, termUrl), browserShareEnv());
    say(copied ? markdownCopied : copyFailed);
  });

  root.hidden = false;
}
