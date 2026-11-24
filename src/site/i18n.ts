import type { Lang } from "../content/index.ts";

export const LANGUAGE_STORAGE_KEY = "dld-language";

export interface UiStrings {
  siteTitle: string;
  description: string;
  languageLabel: string;
  formula: string;
  skipToContent: string;
  graphLabel: string;
  graphHint: string;
  allTerms: string;
  panelLabel: string;
  close: string;
  previous: string;
  next: string;
  intuition: string;
  heardInTheWild: string;
  avoid: string;
  connectsTo: string;
  papers: string;
}

export const UI: Record<Lang, UiStrings> = {
  es: {
    siteTitle: "Diccionario de Deep Learning",
    description: "Vocabulario de deep learning explicado en lenguaje claro, término a término.",
    languageLabel: "Idioma",
    formula: "Fórmula",
    skipToContent: "Saltar al contenido",
    graphLabel: "Grafo de términos",
    graphHint: "Cada nodo es un término; las líneas son conexiones. Pulsa un nodo para abrir su entrada.",
    allTerms: "Todos los términos, en texto",
    panelLabel: "Entrada del término",
    close: "Cerrar",
    previous: "Término anterior",
    next: "Término siguiente",
    intuition: "Intuición",
    heardInTheWild: "Se oye por ahí",
    avoid: "Ojo con",
    connectsTo: "Conecta con",
    papers: "Papers",
  },
  en: {
    siteTitle: "Deep Learning Dictionary",
    description: "Deep learning vocabulary explained in plain language, one term at a time.",
    languageLabel: "Language",
    formula: "Formula",
    skipToContent: "Skip to content",
    graphLabel: "Graph of Terms",
    graphHint: "Each node is a Term; lines are Connections. Select a node to open its entry.",
    allTerms: "All Terms, as text",
    panelLabel: "Term entry",
    close: "Close",
    previous: "Previous Term",
    next: "Next Term",
    intuition: "Intuition",
    heardInTheWild: "Heard in the wild",
    avoid: "Avoid",
    connectsTo: "Connects to",
    papers: "Papers",
  },
};

/** How each language names itself, in its own language. */
export const LANGUAGE_NAMES: Record<Lang, string> = { es: "Español", en: "English" };
