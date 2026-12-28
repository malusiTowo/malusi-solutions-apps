import { describe, expect, it } from "vitest";
import { OVERLAY_MARKER } from "../src/overlay-marker";
import { STORE_MARKER } from "../src/server/fs";
import { findForbidden } from "./forbidden";

describe("production bundle scanner", () => {
  it("flags the overlay and store markers", () => {
    expect(findForbidden(`e.setAttribute("data-annotate-overlay","${OVERLAY_MARKER}")`)).toEqual([
      "annotate overlay",
    ]);
    expect(findForbidden(`writeFile(\`${STORE_MARKER} pid=\${p}\`)`)).toEqual(["annotate store"]);
  });

  it("flags data-source values in JS and as bare Hermes strings", () => {
    expect(findForbidden(`{"data-source":"apps/habitual/api/src/app/page.tsx:12"}`)).toEqual([
      "data-source tag",
    ]);
    expect(findForbidden(`\0apps/habitual/mobile/src/app/(tabs)/index.tsx:7\0`)).toEqual([
      "data-source tag",
    ]);
    expect(findForbidden(`packages/ui/src/card.tsx:5`)).toEqual(["data-source tag"]);
  });

  it("does not flag ordinary production content", () => {
    for (const content of [
      `// [project]/apps/habitual/api/src/app/page.tsx [app-rsc] (ecmascript)`,
      `"data-source"`,
      `https://cdn.example/apps/x.tsx`,
      `node_modules/next/dist/apps/foo.js:12`,
      `function AnnotateMount(){return null}`,
    ]) {
      expect(findForbidden(content), content).toEqual([]);
    }
  });
});
