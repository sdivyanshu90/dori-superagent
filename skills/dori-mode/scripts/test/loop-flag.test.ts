import { expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { run } from "../src/run.ts";
import { withState } from "./fakes.ts";

const cli = join(import.meta.dir, "../src/cli.ts");

test("watch commands validate --loop as minutes and verify-pr validates it as a count", async () => {
  const state = withState();
  try {
    const config = join(state.dir, "config.json");
    writeFileSync(config, JSON.stringify({ stateDir: state.dir, defaultCwd: state.dir, hooks: {} }));
    const invoke = (...args: string[]) =>
      run(
        [
          "env",
          `DORI_CONFIG=${config}`,
          `DORI_STATE_DIR=${state.dir}`,
          "DORI_TELEGRAM_TOKEN=123:not-a-real-token",
          "DORI_TELEGRAM_OWNER_ID=1",
          "DORI_SLACK_TOKEN=xoxb-not-a-real-token",
          process.execPath,
          cli,
          ...args,
        ],
        { timeoutMs: 10_000 },
      );
    for (const args of [[], ["5m"], ["0"], ["1.5"]]) {
      const r = await invoke("verify-pr", "a/b", "1", "--loop", ...args);
      expect(r.code).toBe(2);
      expect(r.out).toContain("loop count must be a positive integer");
    }
    const refused = [
      ["guard", "--loop", "5m"],
      ["guard", "--loop", "1e-9"],
      ["guard", "--loop", "0.016"],
      ["guard", "--loop", "1e308"],
      ["dead-panes", "--loop", "abc"],
      ["freshness", "--loop", "-1"],
      ["guard", "--loop", "Infinity"],
      ["guard", "--loop"],
      ["guard", "--loop", ""],
      ["guard", "--loop", " "],
      ["inbound", "telegram", "--loop", "5m"],
      ["inbound", "slack", "--loop", "abc"],
    ];
    for (const args of refused) {
      const r = await invoke(...args);
      expect({ args, code: r.code, err: r.err, out: r.out }).toEqual({
        args,
        code: 1,
        err: "--loop must be a number of minutes, 0 for one pass or at least 1 second",
        out: "",
      });
    }
    for (const args of [["guard", "--loop", "0"], ["guard"]]) {
      const r = await invoke(...args);
      expect(r.code).toBe(0);
      expect(r.out).toStartWith("HOST_GUARD_READY");
    }
  } finally {
    state.done();
  }
}, 120_000);
