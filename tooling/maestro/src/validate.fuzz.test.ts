import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { errorAnnotation, escapeData } from "./annotate";
import { APP_ID, readAppId } from "./discover";
import { type FlowCheck, KNOWN_COMMANDS, validateFlow } from "./validate";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const APP = "com.example.app";
const check: FlowCheck = { appId: APP, subflow: false, fileExists: () => true };
const known = [...KNOWN_COMMANDS];

/** YAML-ish noise: real Flow fragments spliced with arbitrary text. */
const yamlish = fc
  .array(
    fc.oneof(
      fc.string(),
      fc.constantFrom(
        "---",
        "appId: ",
        APP,
        "- ",
        "  ",
        ":",
        "\n",
        "[",
        "{",
        "&a",
        "*a",
        "!!",
        "#",
      ),
      fc.constantFrom(...known),
    ),
    { maxLength: 40 },
  )
  .map((parts) => parts.join(""));

describe("validateFlow (fuzz)", () => {
  it("never throws and always returns issues with sane line numbers", async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string(), yamlish), (source) => {
        const issues = validateFlow(source, check);
        const lines = source.split("\n").length;
        for (const issue of issues) {
          expect(typeof issue.message).toBe("string");
          if (issue.line !== undefined) {
            expect(issue.line).toBeGreaterThanOrEqual(1);
            expect(issue.line).toBeLessThanOrEqual(lines);
          }
        }
      }),
    );
  });

  it("accepts any Flow built from known commands that asserts something", async () => {
    const command = fc.oneof(
      fc.constantFrom(...known),
      fc.record({ cmd: fc.constantFrom(...known), arg: fc.string({ maxLength: 20 }) }),
    );
    await fc.assert(
      fc.property(fc.array(command, { maxLength: 15 }), (commands) => {
        const items = [
          ...commands.map((c) =>
            typeof c === "string" ? c : c.cmd === "runFlow" ? "back" : { [c.cmd]: c.arg },
          ),
          { assertVisible: "Done" },
        ];
        const source = `appId: ${APP}\n---\n${stringify(items)}`;
        expect(validateFlow(source, check)).toEqual([]);
      }),
    );
  });

  it("rejects any command name it does not know", async () => {
    const unknown = fc
      .stringMatching(/^[a-zA-Z]{1,20}$/)
      .filter((name) => !KNOWN_COMMANDS.has(name));
    await fc.assert(
      fc.property(unknown, (name) => {
        const source = `appId: ${APP}\n---\n- ${name}\n- assertVisible: x\n`;
        const messages = validateFlow(source, check).map((i) => i.message);
        expect(messages.some((m) => m.startsWith("unknown command"))).toBe(true);
      }),
    );
  });
});

describe("annotations (fuzz)", () => {
  it("never contain a raw line break, whatever the file name or message", async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string(), fc.option(fc.nat()), (file, message, line) => {
        const annotation = errorAnnotation({ file, message, line: line ?? undefined });
        expect(annotation).not.toMatch(/[\r\n]/);
        expect(annotation.startsWith("::error file=")).toBe(true);
      }),
    );
  });

  it("escapes reversibly", async () => {
    const unescape = (s: string) =>
      s.replaceAll("%0A", "\n").replaceAll("%0D", "\r").replaceAll("%25", "%");
    await fc.assert(
      fc.property(fc.string(), (text) => {
        expect(unescape(escapeData(text))).toBe(text);
      }),
    );
  });
});

describe("readAppId (fuzz)", () => {
  it("only ever returns a reverse-DNS id", async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string(), (before, pkg) => {
        const id = readAppId(`${before} android: { package: "${pkg}" }`);
        if (id !== null) expect(id).toMatch(APP_ID);
      }),
    );
  });
});
