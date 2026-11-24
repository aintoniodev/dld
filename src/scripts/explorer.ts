// Mounts the graph and the Term panel into the page. The Terms' text list stays in the DOM beneath it.
import { mountExplorer } from "../graph/mount.tsx";

const container = document.getElementById("explorer");
if (container) void mountExplorer(container);
