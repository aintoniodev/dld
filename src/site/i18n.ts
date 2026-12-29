import type { Lang } from "../content/index.ts";

export const LANGUAGE_STORAGE_KEY = "dld-language";

export interface UiStrings {
  /** The site's name: in English on both languages, like every other name (ADR 0008). */
  siteTitle: string;
  /** The part of `siteTitle` set in the accent face in headings. */
  siteTitleAccent: string;
  /** The line that goes with the name. */
  tagline: string;
  /** The aintonio.dev mark in the header, which links to the main site. */
  homeLink: string;
  description: string;
  languageLabel: string;
  formula: string;
  skipToContent: string;
  notFoundTitle: string;
  notFoundText: string;
  mainNavigation: string;
  dictionary: string;
  papers: string;
  /** The page about the idea and the op-spells skill: its title, and its short header link. */
  howItWorks: string;
  howItWorksNav: string;
  /** Heading of a Term's non-Paper sources (standards, documentation, books). */
  sources: string;
  paper: string;
  readPaper: string;
  terms: string;
  authors: string;
  year: string;
  added: string;
  colourBySection: string;
  sectionLegend: string;
  mute: string;
  settings: string;
  theme: string;
  themeColor: string;
  themeLight: string;
  themeDark: string;
  about: string;
  /** The idea behind the name, above the introduction. */
  aboutIdea: string;
  aboutIntro: string;
  aboutHow: string;
  /** Contains `{link}`, where the link to the AI Coding Dictionary goes. */
  aboutInspiration: string;
  share: string;
  copyMarkdown: string;
  linkCopied: string;
  markdownCopied: string;
  copyFailed: string;
  graphLabel: string;
  graphHint: string;
  /** Names the graph's zoom buttons as a group; the same word in both languages. */
  zoom: string;
  zoomIn: string;
  zoomOut: string;
  resetView: string;
  allTerms: string;
  panelLabel: string;
  close: string;
  previous: string;
  next: string;
  intuition: string;
  heardInTheWild: string;
  /** Heading of a Term's Check; "Check" in both languages, as it is in the files. */
  check: string;
  avoid: string;
  connectsTo: string;
  /** Heading of the Spells a Term is cast in; "Spells" in both languages. */
  spells: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchResultsLabel: string;
  /** Exactly one match. */
  searchCountOne: string;
  /** Several matches; `{count}` is replaced by the number. */
  searchCountMany: string;
  searchNone: string;
  /** The panel's link to a Term's own page. */
  readFullEntry: string;
  /** The Term page's link back to the graph with that Term selected. */
  viewInGraph: string;
  /** Names the previous/next links of a Term page. */
  termNavigation: string;
  /** Heading of the small graph on a Term page. */
  termGraphTitle: string;
  /** Accessible name and description of that small graph. */
  termGraphLabel: string;
  termGraphHint: string;
  /** The panel's one-time hint that ← → browse Terms. */
  arrowHint: string;
  /** Accessible name of the loading screen while the graph loads. */
  loading: string;
}

export const UI: Record<Lang, UiStrings> = {
  es: {
    siteTitle: "Words for the Singularity",
    siteTitleAccent: "Singularity",
    tagline: "La singularidad empieza por saber nombrarla",
    homeLink: "aintonio.dev",
    description: "La singularidad empieza por saber nombrarla. Los términos exactos de la IA y de lo que se construye con ella, explicados en lenguaje claro.",
    languageLabel: "Idioma",
    formula: "Fórmula",
    skipToContent: "Saltar al contenido",
    notFoundTitle: "Página no encontrada",
    notFoundText: "La página que buscas no existe. Vuelve al diccionario.",
    mainNavigation: "Principal",
    dictionary: "Diccionario",
    paper: "Artículo",
    papers: "Artículos",
    howItWorks: "Cómo funciona",
    howItWorksNav: "Guía",
    sources: "Fuentes",
    readPaper: "Leer el artículo",
    terms: "Términos",
    authors: "Autores",
    year: "Año",
    added: "Añadido",
    colourBySection: "Colorear por sección",
    sectionLegend: "Leyenda de secciones",
    mute: "Silenciar",
    settings: "Ajustes",
    theme: "Tema",
    themeColor: "Color",
    themeLight: "Claro",
    themeDark: "Oscuro",
    about: "Acerca de",
    aboutIdea: "No puedes pedir lo que no puedes imaginar, y cuesta imaginar algo para lo que no tienes palabra.",
    aboutIntro:
      "Un diccionario personal de los términos exactos que dan a una persona, o a un agente, la palabra para lo que antes describía de forma vaga. Nació del deep learning y ya abarca estadística, decisión, imagen e interacción. Los nombres de los términos y de las secciones van siempre en inglés; cada definición se explica en español y en inglés. El grafo muestra cómo se relacionan los términos: dos términos están conectados cuando el texto en inglés de uno enlaza con el otro.",
    aboutHow: "Los agentes redactan borradores, pero solo entra en el diccionario lo que reviso y acepto.",
    aboutInspiration: "El diseño está copiado, con crédito, de {link}, de Matt Pocock / AI Hero. Los textos son del propio autor.",
    share: "Compartir",
    copyMarkdown: "Copiar como Markdown",
    linkCopied: "Enlace copiado",
    markdownCopied: "Markdown copiado",
    copyFailed: "No se pudo copiar",
    graphLabel: "Grafo de términos",
    graphHint: "Cada nodo es un término; las líneas son conexiones. Pulsa un nodo para abrir el término.",
    zoom: "Zoom",
    zoomIn: "Acercar",
    zoomOut: "Alejar",
    resetView: "Restablecer la vista",
    allTerms: "Todos los términos, en texto",
    panelLabel: "Término",
    close: "Cerrar",
    previous: "Término anterior",
    next: "Término siguiente",
    intuition: "Intuición",
    heardInTheWild: "Se oye por ahí",
    check: "Check",
    avoid: "Ojo con",
    connectsTo: "Conecta con",
    spells: "Spells",
    searchLabel: "Buscar términos",
    searchPlaceholder: "Por nombre o definición",
    searchResultsLabel: "Resultados de la búsqueda",
    searchCountOne: "1 término",
    searchCountMany: "{count} términos",
    searchNone: "sin resultados",
    readFullEntry: "Leer entrada completa",
    viewInGraph: "Ver en el grafo",
    termNavigation: "Navegación entre términos",
    termGraphTitle: "Conexiones en el grafo",
    termGraphLabel: "Grafo de las conexiones directas del término",
    termGraphHint: "El término y sus conexiones directas, coloreados por sección. Pulsa un nodo para abrir su página.",
    arrowHint: "Usa ← → para ir de un término a otro",
    loading: "Cargando",
  },
  en: {
    siteTitle: "Words for the Singularity",
    siteTitleAccent: "Singularity",
    tagline: "The singularity starts with naming it",
    homeLink: "aintonio.dev",
    description: "The singularity starts with naming it. The exact terms of AI, and of what gets built with it, explained in plain language.",
    languageLabel: "Language",
    formula: "Formula",
    skipToContent: "Skip to content",
    notFoundTitle: "Page not found",
    notFoundText: "The page you are looking for does not exist. Go back to the dictionary.",
    mainNavigation: "Main",
    dictionary: "Dictionary",
    paper: "Paper",
    papers: "Papers",
    howItWorks: "How it works",
    howItWorksNav: "Guide",
    sources: "Sources",
    readPaper: "Read the Paper",
    terms: "Terms",
    authors: "Authors",
    year: "Year",
    added: "Added",
    colourBySection: "Colour by Section",
    sectionLegend: "Section legend",
    mute: "Mute",
    settings: "Settings",
    theme: "Theme",
    themeColor: "Colour",
    themeLight: "Light",
    themeDark: "Dark",
    about: "About",
    aboutIdea: "You cannot ask for what you cannot imagine, and it is hard to imagine what you have no word for.",
    aboutIntro:
      "A personal dictionary of the exact terms that give a person, or an agent, the word for what they used to describe vaguely. It began with deep learning and now covers statistics, decisions, imaging and interaction. Terms and Sections are named in English on both sites; every definition is written in Spanish and English. The graph shows how Terms relate: two Terms are connected when one's English text links to the other.",
    aboutHow: "Agents draft Terms, but only what I review and accept goes into the dictionary.",
    aboutInspiration: "The design is a credited copy of {link}, by Matt Pocock / AI Hero. The texts are the author's own.",
    share: "Share",
    copyMarkdown: "Copy as Markdown",
    linkCopied: "Link copied",
    markdownCopied: "Markdown copied",
    copyFailed: "Could not copy",
    graphLabel: "Graph of Terms",
    graphHint: "Each node is a Term; lines are Connections. Select a node to open the Term.",
    zoom: "Zoom",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    resetView: "Reset the view",
    allTerms: "All Terms, as text",
    panelLabel: "Term",
    close: "Close",
    previous: "Previous Term",
    next: "Next Term",
    intuition: "Intuition",
    heardInTheWild: "Heard in the wild",
    check: "Check",
    avoid: "Avoid",
    connectsTo: "Connects to",
    spells: "Spells",
    searchLabel: "Search Terms",
    searchPlaceholder: "By name or definition",
    searchResultsLabel: "Search results",
    searchCountOne: "1 term",
    searchCountMany: "{count} terms",
    searchNone: "no results",
    readFullEntry: "Read full entry",
    viewInGraph: "View in the graph",
    termNavigation: "Term navigation",
    termGraphTitle: "Connections in the graph",
    termGraphLabel: "Graph of the Term's direct Connections",
    termGraphHint: "The Term and its direct Connections, coloured by Section. Select a node to open its page.",
    arrowHint: "Use ← → to move between Terms",
    loading: "Loading",
  },
};

/** The AI Coding Dictionary (Matt Pocock / AI Hero), whose design this dictionary copies (credited in the About panel). */
export const INSPIRATION = { name: "The AI Coding Dictionary", url: "https://aicodingdictionary.com" } as const;

/** How each language names itself, in its own language. */
export const LANGUAGE_NAMES: Record<Lang, string> = { es: "Español", en: "English" };
