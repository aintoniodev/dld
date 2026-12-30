import type { Lang } from "../content/index.ts";

/** The skill the page explains, and where it lives. */
export const SKILL_URL = "https://github.com/aintoniodev/autoskilling/tree/main/op-spells";
export const REPO_URL = "https://github.com/aintoniodev/singularity";
export const INSTALL_COMMAND = "npx skills add aintoniodev/autoskilling --skill op-spells";
export const VOICES = {
  poteto: "https://x.com/poteto/status/2128224903812006072",
  theo: "https://www.youtube.com/watch?v=m-B3jIMMmUE&t=293s",
  pocock: "https://github.com/mattpocock/dictionary-of-ai-coding",
} as const;

/** The real Spell shown as the example. Without it (the test fixtures) the page shows the first one there is. */
export const EXAMPLE_SPELL = "make-a-static-portfolio-feel-alive";
/** How many of its Terms the page spells out. */
export const EXAMPLE_TERMS = 3;

export interface HowItWorksStrings {
  title: string;
  lead: string;
  ideaTitle: string;
  idea: string;
  voices: { name: string; url: string; text: string }[];
  exampleTitle: string;
  exampleIntro: string;
  said: string;
  asked: string;
  stepsTitle: string;
  steps: { name: string; text: string }[];
  loopTitle: string;
  loop: string;
  tryTitle: string;
  tryIntro: string;
  tryUse: string;
  tryPrompt: string;
  skillLink: string;
  repoLink: string;
}

export const HOW_IT_WORKS: Record<Lang, HowItWorksStrings> = {
  es: {
    title: "No puedes pedir lo que no puedes imaginar",
    lead: "La IA ya sabe hacer muchas cosas que nunca le pides, porque no sabes cómo se llaman. Singularity te da la palabra, y una skill la mete en tu prompt.",
    ideaTitle: "La idea",
    idea: "Si pides «algo más chulo», el agente adivina y te da lo de siempre. Un término exacto lleva dentro el patrón, sus casos difíciles y la forma de comprobarlo, porque el modelo ha leído lo que hay escrito sobre él. Por eso aprender vocabulario nuevo es aprender a pedir.",
    voices: [
      { name: "Lauren Tan (@poteto)", url: VOICES.poteto, text: "recomienda aprender palabras nuevas, porque solo puedes pedir lo que eres capaz de imaginar. De ahí nació la skill." },
      { name: "Theo (t3.gg)", url: VOICES.theo, text: "cuenta que no sabemos qué podemos pedirle a un agente, porque seguimos pensando en código." },
      { name: "Matt Pocock", url: VOICES.pocock, text: "mantiene un diccionario que explica la jerga de programar con IA. De ahí viene el diseño de este." },
    ],
    exampleTitle: "Un caso real",
    exampleIntro: "Este prompt pasó por la skill. Las palabras vagas están copiadas tal cual; los términos son los que salieron.",
    said: "Lo que se escribió",
    asked: "Lo que se podía pedir",
    stepsTitle: "Qué hace la skill op-spells",
    steps: [
      { name: "Encuentra lo vago", text: "Lee tu prompt y marca cada palabra que obliga al agente a adivinar." },
      { name: "Busca los términos", text: "Los saca de papers, estándares y campos vecinos, y descarta los que no puede confirmar con una fuente. Solo después consulta Singularity, para que lo ya sabido no limite la búsqueda." },
      { name: "Te pregunta", text: "Tú eliges qué términos usar. Si prefieres aprenderlos, te los enseña uno a uno y te hace un test." },
      { name: "Reescribe el prompt", text: "Cada término entra con lo que debe pasar, su parámetro y un Check: la prueba de que ha funcionado." },
      { name: "Abre un PR", text: "Guarda el caso en este diccionario como un Spell: el problema, tus palabras y los términos que lo resolvieron." },
    ],
    loopTitle: "Cada prompt deja vocabulario",
    loop: "Reviso cada PR antes de aceptarlo. Al aceptarlo, los términos aparecen en el grafo y en {llms}, el archivo que leen los agentes. La próxima vez que alguien use esas mismas palabras vagas, la skill ya sabrá qué términos mirar. Ahora mismo hay {terms} términos y {spells} Spells.",
    tryTitle: "Pruébalo",
    tryIntro: "Instala la skill en tu agente:",
    tryUse: "Y pásale un prompt como lo escribirías siempre:",
    tryPrompt: "/op-spells mete animaciones cool en mi portfolio",
    skillLink: "Ver la skill",
    repoLink: "Ver el repo",
  },
  en: {
    title: "You cannot ask for what you cannot imagine",
    lead: "AI can already do many things you never ask for, because you don't know what they are called. Singularity gives you the word, and a skill puts it in your prompt.",
    ideaTitle: "The idea",
    idea: "Ask for “something cooler” and the agent guesses, then gives you the usual. An exact term carries the pattern, its hard cases and the way to check it, because the model has read what is written about it. That is why learning new vocabulary is learning to ask.",
    voices: [
      { name: "Lauren Tan (@poteto)", url: VOICES.poteto, text: "advises learning new words, because you can only ask for what you are able to imagine. The skill started there." },
      { name: "Theo (t3.gg)", url: VOICES.theo, text: "says we don't know what we can ask an agent for, because we are still thinking in code." },
      { name: "Matt Pocock", url: VOICES.pocock, text: "keeps a dictionary that explains the jargon of coding with AI. The design of this one comes from it." },
    ],
    exampleTitle: "A real case",
    exampleIntro: "This prompt went through the skill. The vague words are copied as written, in their original language; the Terms are the ones that came out.",
    said: "What was written",
    asked: "What could be asked for",
    stepsTitle: "What the op-spells skill does",
    steps: [
      { name: "Finds what is vague", text: "It reads your prompt and marks every word that makes the agent guess." },
      { name: "Digs for terms", text: "It takes them from papers, standards and neighbouring fields, and drops any it cannot confirm with a source. Only then does it consult Singularity, so what is already known does not limit the search." },
      { name: "Asks you", text: "You choose which terms to use. If you would rather learn them, it teaches them one by one and gives you a quiz." },
      { name: "Rewrites the prompt", text: "Each term goes in with what should happen, its parameter and a Check: the test that shows it worked." },
      { name: "Opens a PR", text: "It records the case in this dictionary as a Spell: the problem, your words and the terms that solved it." },
    ],
    loopTitle: "Every prompt leaves vocabulary behind",
    loop: "I review every PR before accepting it. Once accepted, its Terms appear in the graph and in {llms}, the file agents read. The next time someone uses those same vague words, the skill will know which Terms to look at. Right now there are {terms} Terms and {spells} Spells.",
    tryTitle: "Try it",
    tryIntro: "Install the skill in your agent:",
    tryUse: "Then give it a prompt the way you would always write it:",
    tryPrompt: "/op-spells add cool animations to my portfolio",
    skillLink: "See the skill",
    repoLink: "See the repo",
  },
};
