// Mounts the graph and the Term panel into the page. The Terms' text list stays in the DOM beneath it.
import { mountExplorer } from "../graph/mount.tsx";

const container = document.getElementById("explorer");
const screen = document.querySelector<HTMLElement>(".loading-screen");
if (container && screen) void mountExplorer(container, screen);
