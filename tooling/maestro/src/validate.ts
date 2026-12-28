import { isMap, isScalar, isSeq, parseAllDocuments } from "yaml";

/**
 * Static checks for Maestro Flow files, run before CI spends ten minutes booting
 * an emulator. Maestro itself only reports a bad Flow once a device is up, and a
 * Flow with no assertion "passes" while proving nothing.
 */

/** Commands Maestro 2.x accepts. A typo here would otherwise surface only on a device. */
export const KNOWN_COMMANDS: ReadonlySet<string> = new Set([
  "addMedia",
  "assertNoDefectsWithAI",
  "assertNotVisible",
  "assertScreenshot",
  "assertTrue",
  "assertVisible",
  "assertWithAI",
  "back",
  "clearKeychain",
  "clearState",
  "copyTextFrom",
  "doubleTapOn",
  "eraseText",
  "evalScript",
  "extendedWaitUntil",
  "extractTextWithAI",
  "hideKeyboard",
  "inputRandomEmail",
  "inputRandomNumber",
  "inputRandomPersonName",
  "inputRandomText",
  "inputText",
  "killApp",
  "launchApp",
  "longPressOn",
  "openLink",
  "pasteText",
  "pressKey",
  "repeat",
  "retry",
  "runFlow",
  "runScript",
  "scroll",
  "scrollUntilVisible",
  "setAirplaneMode",
  "setClipboard",
  "setLocation",
  "setOrientation",
  "setPermissions",
  "startRecording",
  "stopApp",
  "stopRecording",
  "swipe",
  "takeScreenshot",
  "tapOn",
  "toggleAirplaneMode",
  "travel",
  "waitForAnimationToEnd",
]);

/** Commands that can fail a run on what is on screen. */
const ASSERTIONS: ReadonlySet<string> = new Set([
  "assertNotVisible",
  "assertTrue",
  "assertVisible",
  "assertWithAI",
  "extendedWaitUntil",
  "scrollUntilVisible",
]);

const HEADER_KEYS: ReadonlySet<string> = new Set([
  "appId",
  "env",
  "jsEngine",
  "name",
  "onFlowComplete",
  "onFlowStart",
  "properties",
  "tags",
]);

/**
 * Credentials must come from `-e` / env at run time. These shapes are what a
 * pasted key or password most often looks like in a Flow.
 */
const SECRET_PATTERNS: readonly RegExp[] = [
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{8,}/,
  /\bphc_[A-Za-z0-9]{16,}/,
  /\bsntrys_[A-Za-z0-9_=-]{16,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

export type FlowIssue = { readonly message: string; readonly line?: number };

export type FlowCheck = {
  /** Package the Flow must launch, from the app's `app.config.ts`. */
  readonly appId: string;
  /** Subflows may omit assertions; top-level Flows may not. */
  readonly subflow: boolean;
  /** Whether a `runFlow: file` path (relative to this Flow) exists. */
  readonly fileExists: (relativePath: string) => boolean;
};

/** Every problem in one Flow's source. Never throws, whatever the input. */
export function validateFlow(source: string, check: FlowCheck): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const lineOf = makeLineOf(source);

  let docs: ReturnType<typeof parseAllDocuments>;
  try {
    docs = parseAllDocuments(source, { prettyErrors: false });
  } catch (error) {
    return [{ message: `invalid YAML: ${errorMessage(error)}` }];
  }
  if (!Array.isArray(docs)) return [{ message: "invalid YAML: not a document stream" }];

  for (const doc of docs) {
    for (const error of doc.errors) {
      issues.push({
        message: `invalid YAML: ${firstLine(error.message)}`,
        line: lineOf(error.pos[0]),
      });
    }
  }
  if (issues.length > 0) return issues;

  if (docs.length !== 2) {
    return [{ message: "a Flow is a header (appId, ...) then `---` then a list of commands" }];
  }
  const [header, body] = docs as [(typeof docs)[number], (typeof docs)[number]];

  if (!isMap(header.contents)) {
    return [{ message: "the header must be a mapping with an appId" }];
  }
  for (const pair of header.contents.items) {
    const key = isScalar(pair.key) ? String(pair.key.value) : "";
    if (!HEADER_KEYS.has(key)) {
      issues.push({ message: `unknown header key "${key}"`, line: lineOf(nodePos(pair.key)) });
    }
  }
  const appId = header.contents.get("appId");
  if (typeof appId !== "string" || appId.length === 0) {
    issues.push({ message: "the header has no appId" });
  } else if (appId !== check.appId) {
    issues.push({
      message: `appId "${appId}" does not match the app's package "${check.appId}"`,
      line: lineOf(nodePos(header.contents.get("appId", true))),
    });
  }

  if (!isSeq(body.contents) || body.contents.items.length === 0) {
    issues.push({ message: "the Flow has no commands" });
    return issues;
  }

  const seen = new Set<string>();
  walkCommands(body.contents.items, { check, issues, lineOf, seen });

  if (!check.subflow && ![...seen].some((c) => ASSERTIONS.has(c))) {
    issues.push({
      message: "the Flow asserts nothing: add assertVisible, assertNotVisible or extendedWaitUntil",
    });
  }

  for (const secret of SECRET_PATTERNS) {
    const match = secret.exec(source);
    if (match) {
      issues.push({
        message: "looks like a committed credential; pass it with `-e` at run time instead",
        line: lineOf(match.index),
      });
    }
  }
  return issues;
}

type Walk = {
  check: FlowCheck;
  issues: FlowIssue[];
  lineOf: (offset: number | undefined) => number | undefined;
  seen: Set<string>;
};

function walkCommands(items: readonly unknown[], walk: Walk) {
  for (const item of items) {
    if (isScalar(item) && typeof item.value === "string") {
      checkName(item.value, nodePos(item), walk);
      continue;
    }
    if (!isMap(item) || item.items.length !== 1) {
      walk.issues.push({
        message: "each command is a name, or a mapping with exactly one command",
        line: walk.lineOf(nodePos(item)),
      });
      continue;
    }
    const pair = item.items[0]!;
    const name = isScalar(pair.key) ? String(pair.key.value) : "";
    if (!checkName(name, nodePos(pair.key), walk)) continue;

    const args = pair.value;
    if (name === "runFlow") {
      const file = isScalar(args) ? args.value : isMap(args) ? args.get("file") : undefined;
      if (typeof file === "string" && !walk.check.fileExists(file)) {
        walk.issues.push({
          message: `runFlow file "${file}" does not exist`,
          line: walk.lineOf(nodePos(args)),
        });
      }
    }
    if ((name === "repeat" || name === "retry" || name === "runFlow") && isMap(args)) {
      const nested = args.get("commands", true);
      if (isSeq(nested)) walkCommands(nested.items, walk);
    }
  }
}

function checkName(name: string, pos: number | undefined, walk: Walk): boolean {
  walk.seen.add(name);
  if (KNOWN_COMMANDS.has(name)) return true;
  walk.issues.push({ message: `unknown command "${name}"`, line: walk.lineOf(pos) });
  return false;
}

function nodePos(node: unknown): number | undefined {
  if (node && typeof node === "object" && "range" in node) {
    const range = (node as { range?: unknown }).range;
    if (Array.isArray(range) && typeof range[0] === "number") return range[0];
  }
  return undefined;
}

function makeLineOf(source: string) {
  return (offset: number | undefined) => {
    if (offset === undefined || offset < 0) return undefined;
    let line = 1;
    for (let i = 0; i < offset && i < source.length; i++) if (source[i] === "\n") line++;
    return line;
  };
}

function firstLine(text: string) {
  return text.split("\n", 1)[0] ?? text;
}

function errorMessage(error: unknown) {
  return firstLine(error instanceof Error ? error.message : String(error));
}
