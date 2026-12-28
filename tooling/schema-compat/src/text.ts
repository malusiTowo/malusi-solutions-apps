const LINE_BREAK_ESCAPES: Readonly<Record<string, string>> = {
  "\r": "\\r",
  "\n": "\\n",
  "\u0085": "\\u0085",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

/**
 * Render untrusted text on a single log line. GitHub Actions reads any output line
 * that starts with `::` as a workflow command, so a schema message, file name or
 * parse error must never be able to start a line of its own. Every Unicode line
 * break becomes a visible escape. (`JSON.stringify` is no help for U+2028/U+2029:
 * since ES2019 it leaves them unescaped.)
 */
export function oneLine(text: string): string {
  return text.replace(/[\r\n\u0085\u2028\u2029]/g, (char) => LINE_BREAK_ESCAPES[char] ?? "");
}
