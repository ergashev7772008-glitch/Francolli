import { test } from "node:test";
import assert from "node:assert/strict";
import { createRouter, availability } from "./src/fitRouter.js";
import { allowance } from "./src/fitModels.js";
const signal = new AbortController().signal;
const ok = async () => ({ balance: "4.00", totalUsed: "1" });
const empty = { balance: "0", totalUsed: "5" };
test("Free allowance check", () => {
  assert.equal(availability({ balance: "0", totalUsed: "0" }), "first");
  assert.equal(availability(empty), "credits");
  assert.equal(availability({ balance: "10", totalUsed: "0" }), "unverified");
});
test("Model cooldown persists across requests on one instance", async () => {
  const run = createRouter(),
    seen: string[] = [];
  const send = async (id: string) => {
    seen.push(id);
    if (seen.length === 1) throw { statusCode: 429 };
    return id;
  };
  for (const _ of [1, 2])
    assert.equal((await run(ok, send, signal)).state, "done");
  assert.deepEqual(seen, [allowance[0][0], allowance[1][0], allowance[1][0]]);
});
test("Exhaustion during a switch cancels fallback", async () => {
  let calls = 0;
  const result = await createRouter()(
    () => (calls ? Promise.resolve(empty) : ok()),
    async () => {
      calls++;
      throw { statusCode: 503 };
    },
    signal,
  );
  assert.equal(result.state, "credits");
  assert.equal(calls, 1);
});
test("All eligible models tried at most once", async () => {
  const ids: string[] = [];
  const r = await createRouter()(
    ok,
    async (id) => {
      ids.push(id);
      throw { statusCode: 429 };
    },
    signal,
  );
  assert.equal(r.state, "busy");
  assert.equal(new Set(ids).size, 13);
  assert.equal(ids.length, 13);
  assert.ok(
    ids.every((i) => !i.startsWith("google/") && !i.startsWith("openai/")),
  );
});
for (const [statusCode, message] of [
  [402, "payment required"],
  [401, "auth"],
  [429, "team-wide limit"],
  [503, "content filter"],
  [400, "invalid input"],
  [504, "timeout"],
]) {
  test("Stop on " + message, async () => {
    let calls = 0;
    await createRouter()(
      ok,
      async () => {
        calls++;
        throw { statusCode, message };
      },
      signal,
    );
    assert.equal(calls, 1);
  });
}
test("Missing balance never sends a photo", async () => {
  let calls = 0;
  const r = await createRouter()(
    async () => {
      throw Error();
    },
    async () => calls++,
    signal,
  );
  assert.equal(r.state, "unverified");
  assert.equal(calls, 0);
});
