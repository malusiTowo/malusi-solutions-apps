export interface GateEnv {
  readonly NODE_ENV?: string | undefined;
  readonly SITE_PROTOTYPES_ENABLED?: string | undefined;
}

/** Anything that isn't local dev or tests counts as production, so the default is off. */
export const prototypesEnabled = ({ NODE_ENV, SITE_PROTOTYPES_ENABLED }: GateEnv): boolean =>
  NODE_ENV === "development" || NODE_ENV === "test" || SITE_PROTOTYPES_ENABLED === "1";
