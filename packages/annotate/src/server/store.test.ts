import { mkdtemp, mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Either } from "effect";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decodeStrict } from "../decode";
import { AnnotationDraft, type AnnotationDraftInput } from "../schema";
import { TINY_PNG_DATA_URL, validDraft } from "../testing";
import { makeAnnotationStore } from "./store";

let root: string;
let prototypeDir: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "annotate-store-"));
  prototypeDir = join(root, "apps", "demo", ".prototype");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const draft = (overrides: Partial<AnnotationDraftInput> = {}) =>
  Effect.runSync(decodeStrict(AnnotationDraft)(validDraft(overrides)));

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.either(effect));

const readStore = async () =>
  JSON.parse(await readFile(join(prototypeDir, "annotations.json"), "utf8")) as {
    version: number;
    annotations: Array<{ id: string; status: string; comment: string; screenshot?: string }>;
  };

describe("file-backed annotation store", () => {
  it("creates, lists, filters and updates notes in annotations.json", async () => {
    let clock = Date.parse("2026-12-28T10:00:00.000Z");
    const store = makeAnnotationStore({
      prototypeDir,
      product: "demo",
      now: () => new Date((clock += 1000)),
    });
    const first = await Effect.runPromise(store.create(draft({ route: "/a" })));
    const second = await Effect.runPromise(store.create(draft({ route: "/b", surface: "native" })));
    expect(first).toMatchObject({ product: "demo", status: "open", route: "/a" });

    expect(await Effect.runPromise(store.list())).toHaveLength(2);
    expect((await Effect.runPromise(store.list({ route: "/b" }))).map((n) => n.id)).toEqual([
      second.id,
    ]);
    expect(await Effect.runPromise(store.list({ surface: "native" }))).toHaveLength(1);

    const resolved = await Effect.runPromise(store.update({ id: first.id, status: "resolved" }));
    expect(resolved.status).toBe("resolved");
    expect(resolved.updatedAt > resolved.createdAt).toBe(true);
    expect((await readStore()).annotations.find((n) => n.id === first.id)?.status).toBe("resolved");
    expect(await Effect.runPromise(store.list({ status: "open" }))).toHaveLength(1);
  });

  it("persists dismiss and reopen, and refuses an invalid transition", async () => {
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const note = await Effect.runPromise(store.create(draft()));
    await Effect.runPromise(store.update({ id: note.id, status: "dismissed" }));
    expect((await readStore()).annotations[0]?.status).toBe("dismissed");
    const invalid = await run(store.update({ id: note.id, status: "resolved" }));
    expect(Either.isLeft(invalid) && invalid.left._tag).toBe("InvalidTransitionError");
    await Effect.runPromise(store.update({ id: note.id, status: "open" }));
    expect((await readStore()).annotations[0]?.status).toBe("open");
  });

  it("writes pretty-printed JSON with stable ordering", async () => {
    let clock = Date.parse("2026-12-28T10:00:00.000Z");
    const ids = ["ffffffff-0000-4000-8000-000000000000", "00000000-0000-4000-8000-000000000000"];
    const store = makeAnnotationStore({
      prototypeDir,
      product: "demo",
      now: () => new Date((clock += 1000)),
      generateId: () => ids.shift() as string,
    });
    await Effect.runPromise(store.create(draft({ comment: "first" })));
    await Effect.runPromise(store.create(draft({ comment: "second" })));
    const text = await readFile(join(prototypeDir, "annotations.json"), "utf8");
    expect(text.endsWith("}\n")).toBe(true);
    expect(text).toContain('\n  "annotations": [\n    {\n      "id": ');
    const parsed = JSON.parse(text) as { annotations: Array<{ comment: string }> };
    expect(parsed.annotations.map((n) => n.comment)).toEqual(["first", "second"]);
    expect(Object.keys(JSON.parse(text).annotations[0])).toEqual([
      "id",
      "product",
      "surface",
      "route",
      "locator",
      "source",
      "boundingBox",
      "viewport",
      "comment",
      "status",
      "createdAt",
      "updatedAt",
    ]);
  });

  it("loses no writes when many notes are saved at once", async () => {
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, index) =>
        Effect.runPromise(store.create(draft({ comment: `note ${index}` }))),
      ),
    );
    const saved = (await readStore()).annotations;
    expect(saved).toHaveLength(40);
    expect(new Set(saved.map((n) => n.id))).toEqual(new Set(results.map((n) => n.id)));
  });

  it("serializes writers across two store instances on the same file", async () => {
    const a = makeAnnotationStore({ prototypeDir, product: "demo" });
    const b = makeAnnotationStore({ prototypeDir, product: "demo" });
    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        Effect.runPromise((index % 2 === 0 ? a : b).create(draft({ comment: `n${index}` }))),
      ),
    );
    expect((await readStore()).annotations).toHaveLength(20);
  });

  it("leaves no temp or lock files behind", async () => {
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    await Effect.runPromise(store.create(draft({ screenshot: TINY_PNG_DATA_URL })));
    const files = await readdir(prototypeDir);
    files.sort();
    expect(files).toEqual(["annotations.json", "screenshots"]);
  });

  it("names screenshots after the server-generated id, inside screenshots/", async () => {
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const note = await Effect.runPromise(store.create(draft({ screenshot: TINY_PNG_DATA_URL })));
    expect(note.screenshot).toBe(`screenshots/${note.id}.png`);
    const bytes = await readFile(join(prototypeDir, "screenshots", `${note.id}.png`));
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("\x89PNG");
  });

  it("refuses to follow a symlinked screenshots directory out of .prototype", async () => {
    const outside = join(root, "outside");
    await mkdir(outside, { recursive: true });
    await mkdir(prototypeDir, { recursive: true });
    await symlink(outside, join(prototypeDir, "screenshots"));
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const result = await run(store.create(draft({ screenshot: TINY_PNG_DATA_URL })));
    expect(Either.isLeft(result) && result.left._tag).toBe("UnsafePathError");
    expect(await readdir(outside)).toEqual([]);
  });

  it("does not overwrite a corrupted or partially written annotations.json", async () => {
    await mkdir(prototypeDir, { recursive: true });
    const broken = '{"version":1,"annotations":[{"id":"3f25';
    await writeFile(join(prototypeDir, "annotations.json"), broken);
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const created = await run(store.create(draft()));
    expect(Either.isLeft(created) && created.left._tag).toBe("StoreCorruptedError");
    const listed = await run(store.list());
    expect(Either.isLeft(listed) && listed.left._tag).toBe("StoreCorruptedError");
    expect(await readFile(join(prototypeDir, "annotations.json"), "utf8")).toBe(broken);
  });

  it("treats a structurally invalid file as corrupted too", async () => {
    await mkdir(prototypeDir, { recursive: true });
    await writeFile(
      join(prototypeDir, "annotations.json"),
      JSON.stringify({ version: 1, annotations: [{ id: "x", __proto__: { admin: true } }] }),
    );
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const listed = await run(store.list());
    expect(Either.isLeft(listed) && listed.left._tag).toBe("StoreCorruptedError");
  });

  it("refuses new notes once the cap is reached", async () => {
    const store = makeAnnotationStore({ prototypeDir, product: "demo", maxAnnotations: 2 });
    await Effect.runPromise(store.create(draft()));
    await Effect.runPromise(store.create(draft()));
    const third = await run(store.create(draft()));
    expect(Either.isLeft(third) && third.left._tag).toBe("StoreFullError");
    expect((await readStore()).annotations).toHaveLength(2);
  });

  it("rejects a screenshot whose bytes do not match its type, writing nothing", async () => {
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const html = `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`;
    const result = await run(store.create(draft({ screenshot: html })));
    expect(Either.isLeft(result) && result.left._tag).toBe("ScreenshotRejectedError");
    await expect(readdir(prototypeDir)).rejects.toThrow();
  });

  it("reports an unknown id as not found", async () => {
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const result = await run(
      store.update({ id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301", status: "resolved" }),
    );
    expect(Either.isLeft(result) && result.left._tag).toBe("AnnotationNotFoundError");
  });

  it("waits out a live lock held by another process, then breaks a stale one", async () => {
    await mkdir(prototypeDir, { recursive: true });
    const lock = join(prototypeDir, "annotations.json.lock");
    await writeFile(lock, "held");
    const store = makeAnnotationStore({ prototypeDir, product: "demo" });
    const pending = Effect.runPromise(store.create(draft()));
    await new Promise((resolve) => setTimeout(resolve, 150));
    await rm(lock);
    await expect(pending).resolves.toMatchObject({ status: "open" });

    // An abandoned lock (crashed writer) is broken once it is older than the stale window.
    await writeFile(lock, "abandoned");
    const old = new Date(Date.now() - 60_000);
    const { utimes } = await import("node:fs/promises");
    await utimes(lock, old, old);
    await expect(Effect.runPromise(store.create(draft()))).resolves.toMatchObject({
      status: "open",
    });
  });
});
