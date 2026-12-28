/**
 * GitHub workflow-command escaping. Flow paths and YAML error text come from the
 * PR, so an unescaped newline would let it start a command of its own
 * (`::add-mask::`, `::stop-commands::`) in the job log.
 */

export function escapeData(text: string): string {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

export function escapeProperty(text: string): string {
  return escapeData(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
}

export function errorAnnotation(issue: { file: string; line?: number; message: string }): string {
  const line = issue.line === undefined ? "" : `,line=${issue.line}`;
  return `::error file=${escapeProperty(issue.file)}${line},title=Maestro Flow::${escapeData(issue.message)}`;
}
