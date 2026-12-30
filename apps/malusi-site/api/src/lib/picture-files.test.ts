import { mkdirSync, mkdtempSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { assertPictureFiles } from "./picture-files";

const publicDir = mkdtempSync(join(tmpdir(), "pictures-"));
writeFileSync(join(publicDir, "good.jpg"), "picture");
writeFileSync(join(publicDir, "empty.jpg"), "");
writeFileSync(join(publicDir, "huge.jpg"), "");
truncateSync(join(publicDir, "huge.jpg"), 11 * 1024 * 1024);
mkdirSync(join(publicDir, "folder.jpg"));

const asset = (src: string) => ({ kind: "asset", src, alt: "Any", aspect: "1:1" }) as const;

it("accepts a picture that is there, and placeholders", () => {
  const placeholder = { kind: "placeholder", alt: "Any", aspect: "1:1" } as const;
  expect(() => assertPictureFiles([asset("/good.jpg"), placeholder], publicDir)).not.toThrow();
});

it("names every picture that cannot be served", () => {
  const sources = ["/missing.jpg", "/empty.jpg", "/huge.jpg", "/folder.jpg"];
  expect(() => assertPictureFiles(sources.map(asset), publicDir)).toThrow(
    [
      "Invalid site pictures:",
      "  - /missing.jpg is not in public/",
      "  - /empty.jpg is empty",
      "  - /huge.jpg is over 10 MB",
      "  - /folder.jpg is not in public/",
    ].join("\n"),
  );
});
