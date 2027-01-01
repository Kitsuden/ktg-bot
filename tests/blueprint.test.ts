import { describe, expect, it } from "vitest";

import { diffSteps, fieldChanges, reviewOf } from "#lib/dc/diff.ts";
import { entries, getAt, problemsAt, render, setAt, simulate } from "#lib/dc/model.ts";
import type { Definition, Step } from "#lib/dc/types.ts";

const reply = (content: string, more: Record<string, unknown> = {}): Step => ({ do: "reply", content, ...more });

describe("paths into a definition", () => {
  const def = { commands: [{ name: "hi", description: "Says hi", steps: [reply("a"), reply("b")] }] };

  it("getAt reads a value, and is undefined past a missing part", () => {
    expect(getAt(def, "commands.0.steps.1.content")).toBe("b");
    expect(getAt(def, "commands.4.steps.0")).toBeUndefined();
    expect(getAt(def, "")).toBe(def);
  });

  it("setAt writes into a copy and leaves the original alone", () => {
    const next = setAt(def, "commands.0.steps.1.content", "changed");
    expect(getAt(next, "commands.0.steps.1.content")).toBe("changed");
    expect(getAt(def, "commands.0.steps.1.content")).toBe("b");
  });

  it("setAt makes the lists and groups a new path needs", () => {
    const next = setAt({} as Definition, "panels.0.components.0.0", { type: "button", id: "go" });
    expect(next).toEqual({ panels: [{ components: [[{ type: "button", id: "go" }]] }] });
  });

  it("setAt with undefined removes: a key from a group, an item from a list", () => {
    expect(getAt(setAt(def, "commands.0.description", undefined), "commands.0")).not.toHaveProperty("description");
    expect(getAt(setAt(def, "commands.0.steps.0", undefined), "commands.0.steps")).toEqual([reply("b")]);
  });

  it("problemsAt keeps the problems under a path, with the path made relative", () => {
    const problems = [
      { path: "commands.0.steps.1.content", message: "too long" },
      { path: "commands.0", message: "no description" },
      { path: "commands.01", message: "another command" },
    ];
    expect(problemsAt(problems as never, "commands.0")).toEqual([
      { path: "steps.1.content", message: "too long" },
      { path: "", message: "no description" },
    ]);
  });
});

describe("the parts of a bot", () => {
  it("lists a command, each subcommand, each button that does something, forms and triggers", () => {
    const def: Definition = {
      commands: [
        { name: "ping", description: "d", steps: [reply("pong")] },
        { name: "shop", description: "d", subcommands: [{ name: "buy", description: "d", steps: [] }, { name: "list", description: "d" }] },
      ],
      panels: [{ id: "roles", components: [[{ type: "button", id: "join", label: "Join", steps: [] }, { type: "link", label: "Site", url: "https://example.test" }]] }],
      modals: [{ id: "apply", title: "Apply", inputs: [], steps: [] }],
      triggers: [{ on: "member_join", steps: [] }],
    } as Definition;
    expect(entries(def).map((e) => [e.kind, e.key, e.title])).toEqual([
      ["command", "commands.0", "/ping"],
      ["subcommand", "commands.1.subcommands.0", "/shop buy"],
      ["subcommand", "commands.1.subcommands.1", "/shop list"],
      ["component", "panels.0.components.0.0", "Join"],
      ["modal", "modals.0", "Apply"],
      ["trigger", "triggers.0", expect.any(String)],
    ]);
  });

  it("counts the problems of each part", () => {
    const def: Definition = { commands: [{ name: "a", description: "d", steps: [] }, { name: "b", description: "d", steps: [] }] };
    const counts = entries(def, [{ path: "commands.1.steps.0.content", message: "x" }, { path: "commands.1", message: "y" }] as never).map((e) => e.problems);
    expect(counts).toEqual([0, 2]);
  });
});

describe("placeholders", () => {
  const ctx = { user: { name: "nova", mention: "@nova" }, count: 3, text: "  hello world ", now: { "": "2027-01-01", unix: 1 }, empty: "" };

  it("fills a value by its path, and an unknown one with nothing", () => {
    expect(render("Hi {{user.name}}!", ctx)).toBe("Hi nova!");
    expect(render("Hi {{ user.mention }}{{nope.at.all}}!", ctx)).toBe("Hi @nova!");
  });

  it("applies filters in order", () => {
    expect(render("{{text|trim|upper}}", ctx)).toBe("HELLO WORLD");
    expect(render("{{text|trim|title}}", ctx)).toBe("Hello World");
    expect(render("{{text|trim|truncate:5}}", ctx)).toBe("hello");
    expect(render("{{count|pad:3}}", ctx)).toBe("003");
    expect(render("{{empty|default:nobody}}", ctx)).toBe("nobody");
  });

  it("chooses singular or plural by the number", () => {
    expect(render("{{count}} {{count|plural:coin,coins}}", ctx)).toBe("3 coins");
    expect(render("{{one|plural:coin,coins}}", { one: 1 })).toBe("coin");
  });

  it("a group with a value of its own renders that value; any other group, nothing", () => {
    expect(render("{{now}}", ctx)).toBe("2027-01-01");
    expect(render("[{{user}}]", ctx)).toBe("[]");
  });

  it("is empty for anything that is not text", () => {
    for (const value of [undefined, null, 3, {}, []]) expect(render(value, ctx)).toBe("");
  });
});

describe("a dry run", () => {
  const def: Definition = { commands: [{ name: "coins", description: "d", options: [{ name: "amount", type: "integer" }] }] };

  it("says what each step answers, with sample values filled in", () => {
    const run = simulate(def, "commands.0", [reply("Hello {{user.name}}"), reply("Only you", { ephemeral: true })]);
    expect(run.messages.map((m) => [m.where, m.content, m.ephemeral])).toEqual([
      ["reply", "Hello nova", false],
      ["reply", "Only you", true],
    ]);
    expect(run.trace.map((t) => t.outcome)).toEqual(["ran", "ran"]);
  });

  it("skips a step whose condition does not hold", () => {
    const run = simulate(def, "commands.0", [reply("never", { if: { left: "{{user.name}}", op: "eq", right: "someone-else" } }), reply("always", { if: { left: "{{option.amount}}", op: "gte", right: "3" } })]);
    expect(run.trace.map((t) => t.outcome)).toEqual(["skipped", "ran"]);
    expect(run.messages.map((m) => m.content)).toEqual(["always"]);
  });

  it("stops at a stop step, and says its message only to the person", () => {
    const run = simulate(def, "commands.0", [{ do: "stop", message: "Not allowed" }, reply("unreachable")]);
    expect(run.trace.map((t) => t.outcome)).toEqual(["stopped"]);
    expect(run.messages).toHaveLength(1);
    expect(run.messages[0]).toMatchObject({ content: "Not allowed", ephemeral: true });
  });

  it("keeps a variable a step sets, for the steps after it", () => {
    const run = simulate(def, "commands.0", [{ do: "set_var", name: "greeting", value: "hey {{user.name}}" }, reply("{{var.greeting|upper}}")]);
    expect(run.messages[0].content).toBe("HEY NOVA");
    expect(run.trace[0].vars).toEqual([{ name: "greeting", before: undefined, after: "hey nova" }]);
  });

  it("opens the form a step names", () => {
    const withModal: Definition = { ...def, modals: [{ id: "apply", title: "Apply", inputs: [], steps: [] }] } as Definition;
    expect(simulate(withModal, "commands.0", [{ do: "open_modal", modal: "apply" }]).modal?.id).toBe("apply");
    expect(simulate(withModal, "commands.0", [{ do: "open_modal", modal: "missing" }]).modal).toBeNull();
  });
});

describe("what an edit changed", () => {
  it("fieldChanges lists the settings that differ, with before and after", () => {
    expect(fieldChanges(reply("a", { ephemeral: true }), reply("b", { ephemeral: true }))).toEqual([{ field: "content", before: "a", after: "b" }]);
    expect(fieldChanges(reply("a"), reply("a", { ephemeral: true }))).toEqual([{ field: "ephemeral", before: undefined, after: true }]);
    expect(fieldChanges(reply("a"), reply("a"))).toEqual([]);
  });

  it("identical lists have no marks", () => {
    const steps = [reply("a"), reply("b")];
    expect(diffSteps(steps, steps)).toMatchObject({ marks: [null, null], removed: [] });
  });

  it("a step added in the middle is the only one marked", () => {
    const d = diffSteps([reply("a"), reply("c")], [reply("a"), { do: "wait", seconds: 2 }, reply("c")]);
    expect(d.marks).toEqual([null, "added", null]);
    expect(d.removed).toEqual([]);
  });

  it("an edited step is one changed step, not a removal and an addition", () => {
    const d = diffSteps([reply("a"), reply("old")], [reply("a"), reply("new")]);
    expect(d.marks).toEqual([null, "changed"]);
    expect(d.fields.get(1)).toEqual([{ field: "content", before: "old", after: "new" }]);
    expect(d.removed).toEqual([]);
  });

  it("a step replaced by one of another kind is a removal and an addition", () => {
    const d = diffSteps([reply("a")], [{ do: "wait", seconds: 2 }]);
    expect(d.marks).toEqual(["added"]);
    expect(d.removed).toEqual([reply("a")]);
  });

  it("a removed step is reported", () => {
    const d = diffSteps([reply("a"), reply("b"), reply("c")], [reply("a"), reply("c")]);
    expect(d.marks).toEqual([null, null]);
    expect(d.removed).toEqual([reply("b")]);
  });

  it("reviewOf counts the steps of a whole edit and names new and removed parts", () => {
    const before: Definition = { commands: [{ name: "a", description: "d", steps: [reply("1"), reply("2")] }, { name: "gone", description: "d", steps: [reply("x")] }] };
    const after: Definition = { commands: [{ name: "a", description: "d", steps: [reply("1"), reply("two"), reply("3")] }] };
    const review = reviewOf(before, after);
    expect({ added: review.added, changed: review.changed, removed: review.removed }).toEqual({ added: 1, changed: 1, removed: 1 });
    expect(review.parts.get("commands.0")).toBe("changed");
    expect(review.removedParts.map((p) => p.title)).toEqual(["/gone"]);

    const fresh = reviewOf({ commands: [] }, { commands: [{ name: "new", description: "d", steps: [reply("1"), reply("2")] }] });
    expect(fresh.parts.get("commands.0")).toBe("added");
    expect(fresh.added).toBe(2);
  });
});
