import { readFileSync } from "node:fs";
import path from "node:path";

import type { WorldTopology } from "~/lib/world-map";

export const topologyFile = path.resolve(
  import.meta.dirname,
  "../../public/geo/countries-110m.json",
);

/** The real file that the site serves. */
export const topology = JSON.parse(readFileSync(topologyFile, "utf8")) as WorldTopology;
