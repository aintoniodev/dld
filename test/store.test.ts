import { afterEach, describe, expect, it, vi } from "vitest";

// The store is a module singleton that reads the URL, so each test gets a fresh copy and a tiny stand-in for the page.
async function freshStore() {
  vi.resetModules();
  const page = { search: "" };
  vi.stubGlobal("location", {
    get search() {
      return page.search;
    },
    pathname: "/",
    hash: "",
  });
  vi.stubGlobal("history", {
    pushState: (_state: unknown, _title: string, url: string) => {
      page.search = url.slice(url.indexOf("?") === -1 ? url.length : url.indexOf("?"));
    },
  });
  vi.stubGlobal("addEventListener", () => {});
  return { page, store: await import("../src/graph/store.ts") };
}

describe("explorer store", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens a Term the reader picked before the Term list had loaded, once it has", async () => {
    const { store, page } = await freshStore();

    store.openTerm("attention"); // e.g. a search result clicked while the explorer data is still downloading
    expect(store.getExplorerState().selected).toBeNull();

    store.startExplorer(["softmax", "attention"]);

    expect(store.getExplorerState().selected).toBe("attention");
    expect(page.search).toBe("?term=attention");
  });

  it("forgets a Term picked early that turns out not to exist", async () => {
    const { store } = await freshStore();

    store.openTerm("nope");
    store.startExplorer(["softmax"]);

    expect(store.getExplorerState().selected).toBeNull();
  });

  it("lets a later close cancel an early pick", async () => {
    const { store } = await freshStore();

    store.openTerm("softmax");
    store.closeTerm();
    store.startExplorer(["softmax"]);

    expect(store.getExplorerState().selected).toBeNull();
  });

  it("an early pick wins over ?term= in the address", async () => {
    const { store, page } = await freshStore();
    page.search = "?term=softmax";

    store.openTerm("attention");
    store.startExplorer(["softmax", "attention"]);

    expect(store.getExplorerState().selected).toBe("attention");
  });
});
