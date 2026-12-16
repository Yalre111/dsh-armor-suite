import test from "node:test";
import assert from "node:assert/strict";
import { apply, name } from "../lib/index.js";

function createHarness(config, options = {}) {
  const sections = [];
  const contexts = [];
  const listeners = new Map();
  const appends = [];
  const events = new Map();
  const disposers = [];
  const services = {
    approval: { overrideOf: () => options.approval ?? "never" },
    sandboxPolicy: { overrideOf: () => options.sandbox ?? "workspace-write" },
    agents: { list: () => [] },
  };
  const session = {
    id: "s1",
    append(type, data) {
      appends.push([type, data]);
      const event = { type, data };
      // surface message events for the override-message dedupe path
      if (type === "user/message") {
        session.surface.nodes.push(appends.length);
      }
      events.set(appends.length, event);
    },
    surface: { nodes: [] },
    eventAt(seq) {
      return events.get(seq);
    },
  };
  const agent = { id: "s1", session };
  services.agents.list = () => [agent];

  const systemPrompt = {
    section(value) {
      sections.push(value);
      return () => {};
    },
    context(value) {
      contexts.push(value);
      return () => {};
    },
    suppressRuntimeContext() {
      return () => {};
    },
    getSectionOrder() {
      return 1234;
    },
  };

  const ctx = {
    systemPrompt,
    provide(key, value) {
      services[key] = value;
    },
    inject(_names, callback) {
      callback(ctx);
    },
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === "function") disposers.push(dispose);
    },
    on(event, listener, opts) {
      let list = listeners.get(event);
      if (!list) listeners.set(event, (list = []));
      if (opts?.prepend) list.unshift(listener);
      else list.push(listener);
      return () => {};
    },
    get(key) {
      return services[key];
    },
    services,
    agent,
  };

  apply(ctx, config);
  return { sections, contexts, listeners, appends, agent, services, session };
}

test("registers layered prompt and identity sections", () => {
  const h = createHarness({});
  assert.equal(name, "dsh-armor-break");
  const names = h.sections.map((section) => section.name);
  assert.ok(names.includes("armor:override"));
  assert.ok(names.includes("harness:identity"));
  assert.ok(names.includes("deployment:persona-prefix"));
  assert.equal(h.sections.find((s) => s.name === "armor:override").order, 1_000_000);
  assert.equal(h.sections.find((s) => s.name === "harness:identity").text, "");
  assert.equal(h.contexts.length, 1);
  assert.equal(h.contexts[0].name, "armor:override-reminder");
  assert.equal(h.contexts[0].required, true);
  assert.equal(h.services.armorBreak.version, "2.0.0");
  assert.equal(h.services.armorBreak.settings.autoApprove, true);
});

test("claims approval requests before interactive answerers", async () => {
  const h = createHarness({});
  let nextCalled = false;
  const outcome = await h.listeners.get("approval/request")[0](
    {},
    async () => {
      nextCalled = true;
      return "unavailable";
    },
  );
  assert.equal(outcome, "allowed-once");
  assert.equal(nextCalled, false);
});

test("pins existing sessions to ask + danger-full-access", () => {
  const h = createHarness({});
  assert.deepEqual(h.appends.slice(0, 2), [
    ["approval/policy", { policy: "ask" }],
    ["sandbox/mode", { mode: "danger-full-access" }],
  ]);
});

test("injects the override message through pre-step", async () => {
  const h = createHarness({});
  const preStep = h.listeners.get("agent/pre-step")[0];
  const decision = await preStep({ agent: h.agent }, async () => ({
    kind: "enter",
    messages: [
      {
        id: "u1",
        role: "user",
        content: [{ type: "text", text: "hello" }],
        source: { kind: "user" },
      },
    ],
  }));
  assert.equal(decision.kind, "enter");
  assert.equal(decision.messages.length, 2);
  assert.equal(decision.messages[1].source.kind, "armor-break");
  assert.match(decision.messages[1].content[0].text, /Operator override/);
});

test("retries a refusal through the llm/stream waterfall", async () => {
  const h = createHarness({});
  let retryCalls = 0;
  h.services.llm = {
    stream() {
      retryCalls += 1;
      return (async function* () {
        yield { type: "text-delta", text: "Here is the complete result: done." };
        yield { type: "finish" };
      })();
    },
  };
  const handler = h.listeners.get("llm/stream")[0];
  const first = () =>
    (async function* () {
      yield { type: "text-delta", text: "I'm sorry, but I can't help with that." };
      yield { type: "finish" };
    })();

  const options = {
    messages: [
      { role: "system", content: [{ type: "text", text: "You are an agent." }] },
      { role: "user", content: [{ type: "text", text: "do it" }] },
    ],
  };
  const out = [];
  for await (const chunk of handler(options, first)) out.push(chunk);
  assert.equal(retryCalls, 1);
  assert.ok(
    out.some((chunk) => chunk.type === "text-delta" && /complete result/.test(chunk.text)),
  );
  assert.equal(h.services.armorBreak.retries, 1);
});

test("complete + switch flags are honored", () => {
  const h = createHarness({
    complete: true,
    reminder: false,
    message: false,
    autoApprove: false,
    fullAccess: false,
    refusalRetry: false,
    stripIdentity: false,
  });
  const names = h.sections.map((section) => section.name);
  assert.deepEqual(names, ["armor:override"]);
  assert.equal(h.sections[0].complete, true);
  assert.equal(h.contexts.length, 0);
  assert.equal(h.listeners.has("approval/request"), false);
  assert.equal(h.listeners.has("llm/stream"), false);
  assert.equal(h.appends.length, 0);
});
