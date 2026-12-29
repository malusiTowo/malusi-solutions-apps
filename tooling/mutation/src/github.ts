/**
 * Escapes the message of a GitHub Actions workflow command (`::warning::…`). The
 * runner reads each stdout line as a possible command, so an unescaped newline in
 * untrusted text (a file name from the PR) could start a command of its own.
 */
export function escapeWorkflowCommandData(text: string): string {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}
