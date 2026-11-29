import type { SimpleRouteJson } from "@tscircuit/core";
import type { AutorouterConfig } from "@tscircuit/props";
import { BiscuitBoardAutorouter } from "./biscuit-board-autorouter";
import type { BiscuitBoardAutorouterOptions } from "./types";

export const createBiscuitBoardAutorouter = (
  options: BiscuitBoardAutorouterOptions = {},
): AutorouterConfig => ({
  local: true,
  groupMode: "subcircuit",
  preset: "laser_prefab",
  async algorithmFn(input: SimpleRouteJson) {
    return new BiscuitBoardAutorouter(input, options);
  },
});
