import type { Lang } from "../content/index.ts";

export const LANGUAGE_STORAGE_KEY = "dld-language";

export interface UiStrings {
  siteTitle: string;
  description: string;
  languageLabel: string;
  formula: string;
  skipToContent: string;
  notFoundTitle: string;
  notFoundText: string;
  mainNavigation: string;
  dictionary: string;
  papers: string;
  readPaper: string;
  terms: string;
  authors: string;
  year: string;
  added: string;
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
  searchLabel: string;
  searchPlaceholder: string;
  searchResultsLabel: string;
  /** Exactly one match. */
  searchCountOne: string;
  /** Several matches; `{count}` is replaced by the number. */
  searchCountMany: string;
  searchNone: string;
}

export const UI: Record<Lang, UiStrings> = {
  es: {
    siteTitle: "Diccionario de Deep Learning",
    description: "Vocabulario de deep learning explicado en lenguaje claro, término a término.",
    languageLabel: "Idioma",
    formula: "Fórmula",
    skipToContent: "Saltar al contenido",
    notFoundTitle: "Página no encontrada",
    notFoundText: "La página que buscas no existe. Vuelve al diccionario.",
    mainNavigation: "Principal",
    dictionary: "Diccionario",
    papers: "Artículos",
    readPaper: "Leer el artículo",
    terms: "Términos",
    authors: "Autores",
    year: "Año",
    added: "Añadido",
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
    searchLabel: "Buscar términos",
    searchPlaceholder: "Por nombre o definición",
    searchResultsLabel: "Resultados de la búsqueda",
    searchCountOne: "1 resultado",
    searchCountMany: "{count} resultados",
    searchNone: "Sin resultados",
  },
  en: {
    siteTitle: "Deep Learning Dictionary",
    description: "Deep learning vocabulary explained in plain language, one term at a time.",
    languageLabel: "Language",
    formula: "Formula",
    skipToContent: "Skip to content",
    notFoundTitle: "Page not found",
    notFoundText: "The page you are looking for does not exist. Go back to the dictionary.",
    mainNavigation: "Main",
    dictionary: "Dictionary",
    papers: "Papers",
    readPaper: "Read the Paper",
    terms: "Terms",
    authors: "Authors",
    year: "Year",
    added: "Added",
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
    searchLabel: "Search Terms",
    searchPlaceholder: "By name or definition",
    searchResultsLabel: "Search results",
    searchCountOne: "1 result",
    searchCountMany: "{count} results",
    searchNone: "No results",
  },
};

/** How each language names itself, in its own language. */
export const LANGUAGE_NAMES: Record<Lang, string> = { es: "Español", en: "English" };
