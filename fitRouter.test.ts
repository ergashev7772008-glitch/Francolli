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

import {
  cloudflare,
  freeEditors,
  frame,
  description,
  openRouter,
  tryProviders,
  type Outfit,
} from "./src/fitProviders.js";
const success = {
  state: "done",
  output: {
    mediaType: "image/jpeg",
    uint8Array: new Uint8Array([255, 216, 255]),
  },
};
const sample: Outfit = {
  source: "mannequin",
  person: "data:image/jpeg;base64,/9j/",
  items: [0, 1, 2].map((slot) => ({
    slot,
    photo: "data:image/jpeg;base64,/9j/",
    color: "#123456",
  })),
};
test("Independent allowances advance once, including when a team is out of credit", async () => {
  let calls = 0;
  const result = await tryProviders(
    [
      async () => {
        calls++;
        throw { statusCode: 429 };
      },
      async () => {
        calls++;
        return { state: "credits" };
      },
      async () => {
        calls++;
        return success;
      },
      async () => {
        calls++;
        return success;
      },
    ],
    signal,
  );
  assert.equal(result, success);
  assert.equal(calls, 3);
});
test("Safety overrides HTTP codes, credit errors and provider switching", async () => {
  let calls = 0;
  for (const code of [403, 402, 429, 503]) {
    const result = await tryProviders(
      [
        async () => {
          throw { statusCode: code, message: "blocked by content policy" };
        },
        async () => {
          calls++;
          return success;
        },
      ],
      signal,
    );
    assert.equal(result.state, "safety");
  }
  assert.equal(calls, 0);
});
test("Cancellation prevents starting new providers", async () => {
  const ac = new AbortController();
  let calls = 0;
  await tryProviders(
    [
      async () => {
        ac.abort();
        return { state: "busy" };
      },
      async () => {
        calls++;
        return success;
      },
    ],
    ac.signal,
  );
  assert.equal(calls, 0);
});
const editor = {
  id: "test/edit:free",
  architecture: {
    input_modalities: ["text", "image"],
    output_modalities: ["image", "text"],
  },
  pricing: { prompt: "0", completion: "0" },
};
test("OpenRouter requires free image editing, never paid or text-only substitutes", () => {
  assert.deepEqual(
    freeEditors([
      editor,
      { ...editor, id: "paid" },
      { ...editor, pricing: { image: "0.01" } },
      {
        ...editor,
        architecture: {
          input_modalities: ["text"],
          output_modalities: ["image"],
        },
      },
      null,
    ]),
    [editor.id],
  );
});
test("Multi-reference editing goes to the next configured provider on quota", async (context) => {
  const requests: string[] = [];
  context.mock.method(
    globalThis,
    "fetch",
    async (url: string, opts: RequestInit) => {
      requests.push(url);
      if (url.startsWith("https://api.cloudflare.com/")) {
        const form = opts.body as FormData;
        for (let i = 0; i < 4; i++)
          assert.equal(
            (form.get("input_image_" + i) as Blob).type,
            "image/jpeg",
          );
        assert.match(String(form.get("prompt")), /Image 3: footwear/);
        return Response.json(
          { errors: [{ message: "daily quota" }] },
          { status: 429 },
        );
      }
      if (url.endsWith("/models")) return Response.json({ data: [editor] });
      const input = JSON.parse(opts.body as string);
      assert.equal(input.model, editor.id);
      assert.equal(input.messages[0].content.length, 5);
      assert.equal(input.provider.data_collection, "deny");
      return Response.json({
        choices: [
          { message: { images: [{ image_url: { url: sample.person } }] } },
        ],
      });
    },
  );
  const result = await tryProviders(
    [cloudflare(sample, "id", "token"), openRouter(sample, "key")],
    signal,
  );
  assert.equal(requests.length, 3);
  assert.equal(result.output?.mediaType, "image/jpeg");
});
test("Cloud framing retains portrait, landscape, square and bounded dimensions", () => {
  assert.deepEqual(frame(), { width: 768, height: 1024 });
  assert.deepEqual(frame(9 / 16), { width: 576, height: 1024 });
  assert.deepEqual(frame(16 / 9), { width: 1024, height: 576 });
  assert.deepEqual(frame(1), { width: 1024, height: 1024 });
  assert.deepEqual(frame(9999), { width: 1024, height: 256 });
  assert.deepEqual(frame(NaN), frame());
});
test("A camera photo keeps its shape in the Cloudflare request", async (context) => {
  context.mock.method(
    globalThis,
    "fetch",
    async (_url: string, opts: RequestInit) => {
      const body = opts.body as FormData;
      assert.equal(body.get("width"), "576");
      assert.equal(body.get("height"), "1024");
      assert.match(String(body.get("prompt")), /original photo/);
      return Response.json({ success: true, result: { image: "/9j/" } });
    },
  );
  const result = await cloudflare(
    { ...sample, source: "photo", aspect: 9 / 16 },
    "account",
    "token",
  )(signal);
  assert.equal(result.provider, "Cloudflare");
  assert.equal(result.state, "done");
});
test("Try image-only free editors beyond the first four without repeating IDs", async (context) => {
  const editors = Array.from({ length: 5 }, (_, i) => ({
    ...editor,
    id: "test/" + i + ":free",
    architecture: { ...editor.architecture, output_modalities: ["image"] },
  }));
  const seen: string[] = [];
  context.mock.method(
    globalThis,
    "fetch",
    async (url: string, opts: RequestInit) => {
      if (url.endsWith("/models"))
        return Response.json({ data: [editors[0], ...editors] });
      const input = JSON.parse(opts.body as string);
      seen.push(input.model);
      assert.deepEqual(input.modalities, ["image"]);
      if (input.model !== editors[4].id)
        return Response.json(
          { error: { code: 429, message: "model overloaded" } },
          { status: 429 },
        );
      return Response.json({
        choices: [
          { message: { images: [{ image_url: { url: sample.person } }] } },
        ],
      });
    },
  );
  const result = await openRouter(sample, "key")(signal);
  assert.equal(result.provider, "OpenRouter");
  assert.equal(result.state, "done");
  assert.deepEqual(
    seen,
    editors.map((e) => e.id),
  );
});

import { cloudflarePage, cloudflareStatus } from "./src/cloudflareSetup.js";
test("Cloudflare setup distinguishes absent fields and never displays credential values", () => {
  const account = "a".repeat(32),
    token = "sample-token-for-test";
  assert.equal(cloudflareStatus(undefined, token).id, "missing");
  assert.equal(cloudflareStatus(account, "").key, "missing");
  assert.equal(cloudflareStatus("not-an-id", token).id, "invalid");
  assert.equal(cloudflareStatus(account, "Bearer " + token).key, "invalid");
  const ready = cloudflareStatus(account, token);
  assert.equal(ready.configured, true);
  for (const status of [
    ready,
    cloudflareStatus(account, "Bearer " + token),
    cloudflareStatus(undefined, token),
  ]) {
    const page = cloudflarePage(status);
    assert.equal(page.includes(account), false);
    assert.equal(page.includes(token), false);
  }
});

import { fittingMessage, fitProblem, methodLabel } from "./src/fitClient.js";
test("Photo and mannequin share the customer-facing progress text", () => {
  assert.equal(fittingMessage(false), "Kiyimingiz moslanayapti…");
  assert.match(fittingMessage(true), /одежду/);
  assert.match(methodLabel("Cloudflare", false), /Cloudflare/);
});
test("Cloud failures suggest a retry, with no device-rendering claim", () => {
  for (const state of ["credits", "setup", "service", "busy", "offline"]) {
    assert.match(fitProblem(state, false), /urinib/);
    assert.doesNotMatch(fitProblem(state, false), /qurilma/i);
  }
});

test("Cloudflare spends one output megapixel on a full studio portrait", async (context) => {
  const requests: string[] = [];
  context.mock.method(
    globalThis,
    "fetch",
    async (_: string, opts: RequestInit) => {
      const body = opts.body as FormData;
      requests.push(body.get("width") + "x" + body.get("height"));
      assert.match(String(body.get("prompt")), /same fully clothed faceless/);
      assert.match(String(body.get("prompt")), /Correct stretched textures/);
      assert.match(String(body.get("prompt")), /Image 3: footwear/);
      return Response.json({ success: true, result: { image: "/9j/" } });
    },
  );
  const result = await cloudflare(sample, "id", "token")(signal);
  assert.equal(result.state, "done");
  assert.deepEqual(requests, ["832x1248"]);
});

test("Only an explicit dimension rejection retries the smaller portrait", async (context) => {
  const requests: string[] = [];
  context.mock.method(
    globalThis,
    "fetch",
    async (_: string, opts: RequestInit) => {
      const body = opts.body as FormData;
      requests.push(body.get("width") + "x" + body.get("height"));
      if (requests.length === 1)
        return Response.json(
          { errors: [{ message: "height must be <= 1024" }] },
          { status: 400 },
        );
      return Response.json({ success: true, result: { image: "/9j/" } });
    },
  );
  const result = await cloudflare(sample, "id", "token")(signal);
  assert.equal(result.state, "done");
  assert.deepEqual(requests, ["832x1248", "688x1024"]);
});

test("Mannequin safety rejections are final even when dimensions are mentioned", async (context) => {
  let calls = 0;
  context.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json(
      { errors: [{ message: "Content policy violation at height 1248" }] },
      { status: 400 },
    );
  });
  const result = await cloudflare(sample, "id", "token")(signal);
  assert.equal(result.state, "safety");
  assert.equal(calls, 1);
});

test("Studio edits follow the 3D viewing angle without changing the photo prompt", () => {
  assert.match(
    description({ ...sample, angle: 45 }),
    /front view facing the right/,
  );
  assert.match(description({ ...sample, angle: 180 }), /Back view/);
  assert.match(
    description({ ...sample, angle: 270 }),
    /Side profile facing left/,
  );
  assert.match(description({ ...sample, angle: 359 }), /Front view/);
  assert.doesNotMatch(
    description({ ...sample, source: "photo", angle: 180 }),
    /Back view/,
  );
});
