/**
 * Render untrusted text on a single log line. GitHub Actions reads any output line
 * that starts with `::` as a workflow command, so a schema message, file name or
 * parse error must never be able to start a line of its own. Line breaks become
 * visible escapes (`\n`, `\r`, `\u2028`).
 */
export function oneLine(text: string): string {
  return text.replace(/[\r\n\u2028\u2029]/g, (char) => JSON.stringify(char).slice(1, -1));
}
