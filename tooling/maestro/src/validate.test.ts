import { describe, expect, it } from "vitest";
import { type FlowCheck, validateFlow } from "./validate";

const APP = "com.example.app";
const check = (overrides: Partial<FlowCheck> = {}): FlowCheck => ({
  appId: APP,
  subflow: false,
  fileExists: () => true,
  ...overrides,
});

const flow = (body: string, header = `appId: ${APP}`) => `${header}\n---\n${body}`;
const messages = (source: string, c?: Partial<FlowCheck>) =>
  validateFlow(source, check(c)).map((i) => i.message);

describe("validateFlow", () => {
  it("accepts a well-formed Flow", () => {
    const source = flow(
      [
        "- launchApp",
        "- tapOn:",
        "    id: go",
        "- assertVisible: Done",
        "- takeScreenshot: x",
      ].join("\n"),
      `appId: ${APP}\nname: Demo\ntags:\n  - smoke`,
    );
    expect(messages(source)).toEqual([]);
  });

  it("reports invalid YAML with a line number", () => {
    const issues = validateFlow(flow("- tapOn: [unclosed"), check());
    expect(issues[0]?.message).toMatch(/^invalid YAML/);
    expect(issues[0]?.line).toBeGreaterThan(0);
  });

  it("requires a header and a command list", () => {
    expect(messages("- launchApp")).toEqual([
      "a Flow is a header (appId, ...) then `---` then a list of commands",
    ]);
    expect(messages(flow("[]"))).toContain("the Flow has no commands");
    expect(messages("")).toHaveLength(1);
  });

  it("rejects a wrong or missing appId", () => {
    expect(messages(flow("- assertVisible: x", "appId: com.other.app"))[0]).toMatch(
      /does not match/,
    );
    expect(messages(flow("- assertVisible: x", "name: no id"))).toContain(
      "the header has no appId",
    );
  });

  it("rejects unknown header keys and commands, including nested ones", () => {
    const source = flow(
      [
        "- tapOnn: x",
        "- repeat:",
        "    times: 2",
        "    commands:",
        "      - swipeLeft",
        "- assertVisible: x",
      ].join("\n"),
      `appId: ${APP}\nappid: typo`,
    );
    expect(messages(source)).toEqual([
      'unknown header key "appid"',
      'unknown command "tapOnn"',
      'unknown command "swipeLeft"',
    ]);
  });

  it("rejects a command mapping with more than one key", () => {
    expect(messages(flow("- tapOn: a\n  inputText: b\n- assertVisible: x"))[0]).toMatch(
      /exactly one command/,
    );
  });

  it("checks runFlow targets exist", () => {
    const source = flow("- runFlow: subflows/missing.yaml\n- assertVisible: x");
    expect(messages(source, { fileExists: () => false })).toEqual([
      'runFlow file "subflows/missing.yaml" does not exist',
    ]);
    const mapped = flow("- runFlow:\n    when:\n      visible: x\n    file: gone.yaml\n- back");
    expect(messages(mapped, { fileExists: () => false, subflow: true })).toEqual([
      'runFlow file "gone.yaml" does not exist',
    ]);
  });

  it("requires an assertion in a top-level Flow but not in a subflow", () => {
    const source = flow("- launchApp\n- tapOn: Go");
    expect(messages(source)[0]).toMatch(/asserts nothing/);
    expect(messages(source, { subflow: true })).toEqual([]);
  });

  it("flags committed credentials but allows env references", () => {
    const leaked = flow("- inputText: sk_live_abcdefghijklmnop\n- assertVisible: x");
    expect(messages(leaked)[0]).toMatch(/committed credential/);
    expect(messages(flow("- inputText: ${MAESTRO_TEST_PASSWORD}\n- assertVisible: x"))).toEqual([]);
  });
});
