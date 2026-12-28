import type { MutantCoverage } from "@stryker-mutator/api/core";
import { inject } from "vitest";

declare module "vitest" {
  interface ProvidedContext {
    globalNamespace: string;
    mode: "dry-run" | "mutant";
  }
}

type StrykerGlobals = Record<string, { mutantCoverage?: MutantCoverage } | undefined>;

// Instrumented code creates the coverage object lazily, the first time a mutated file
// executes. If no test loads any mutated file (every file in the run is untested),
// the dry run reports no coverage object at all. Stryker reads that as "coverage
// unavailable", runs every mutant against every test and reports untested code as
// Survived instead of NoCoverage. Creating the empty object up front makes "nothing
// was covered" explicit.
if (inject("mode") === "dry-run") {
  const globals = globalThis as unknown as StrykerGlobals;
  const namespace = (globals[inject("globalNamespace")] ??= {});
  namespace.mutantCoverage ??= { static: {}, perTest: {} };
}
