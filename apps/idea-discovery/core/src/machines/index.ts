/** Client-safe: XState machines shared by the server pipeline and the dashboard. */
export { nextSessionState, type SessionEvent, sessionMachine } from "./session";
export { nextTriageStatus, type TriageEvent, triageMachine } from "./triage";
