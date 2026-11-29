import { expect, test } from "bun:test";
import {
  BiscuitBoardAutorouter,
  BiscuitBoardRoutingPipelineSolver,
  createBiscuitBoardAutorouter,
} from "../lib";

type AutorouterInput = ConstructorParameters<typeof BiscuitBoardAutorouter>[0];

const createEmptyBoardInput = (): AutorouterInput => ({
  bounds: { minX: -5, minY: -5, maxX: 5, maxY: 5 },
  layerCount: 2,
  minTraceWidth: 0.15,
  obstacles: [],
  connections: [],
});

test("solves boards with zero routable wire segments without failing repair limits", () => {
  const input = createEmptyBoardInput();
  const pipeline = new BiscuitBoardRoutingPipelineSolver(input);
  pipeline.solve();
  expect(pipeline.failed).toBe(false);
  expect(pipeline.solved).toBe(true);
  expect(pipeline.getOutput()?.traces).toEqual([]);

  const autorouter = new BiscuitBoardAutorouter(input);
  expect(autorouter.solveSync()).toEqual([]);
  expect(autorouter.getOutputSimpleRouteJson()?.traces).toEqual([]);
});

test("clears isRouting before firing complete handlers and cancels stopped runs", async () => {
  const config = createBiscuitBoardAutorouter();
  const autorouter = (await config.algorithmFn!(
    createEmptyBoardInput(),
  )) as BiscuitBoardAutorouter;

  const isRoutingDuringComplete: boolean[] = [];
  autorouter.on("complete", () => {
    isRoutingDuringComplete.push(autorouter.isRouting);
  });

  autorouter.start();
  autorouter.stop();
  autorouter.start();

  await new Promise<void>((resolve) => {
    queueMicrotask(resolve);
  });

  expect(isRoutingDuringComplete).toEqual([false]);
  expect(autorouter.isRouting).toBe(false);
});
