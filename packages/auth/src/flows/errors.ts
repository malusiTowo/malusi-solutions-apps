/**
 * The only error a flow shows to a person. Actors translate provider errors into
 * one of these; anything else becomes the generic message, so an unexpected
 * exception can never put internals on screen.
 */
export class FlowError extends Error {
  override readonly name = "FlowError";
}

export const GENERIC_FLOW_ERROR = "Something went wrong. Please try again.";

export const flowMessage = (error: unknown): string =>
  error instanceof FlowError && error.message.trim() !== "" ? error.message : GENERIC_FLOW_ERROR;
