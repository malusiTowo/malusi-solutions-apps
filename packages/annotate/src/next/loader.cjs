// @ts-check
// CommonJS: Turbopack and webpack run loaders with require() in plain Node.
"use strict";

const babel = require("@babel/core");
const sourcePlugin = require("../babel/plugin.cjs");

/**
 * @typedef {object} LoaderOptions
 * @property {string} [root]
 */

/**
 * @typedef {object} LoaderContext
 * @property {string} resourcePath
 * @property {() => LoaderOptions} getOptions
 * @property {() => (error: Error | null, content?: string, map?: unknown) => void} async
 */

/**
 * @typedef {NonNullable<import("@babel/core").TransformOptions["inputSourceMap"]>} InputSourceMap
 */

/**
 * Previous loaders may pass a source map as an object or a JSON string.
 *
 * @param {unknown} map
 * @returns {InputSourceMap | undefined}
 */
function toInputSourceMap(map) {
  let candidate = map;
  if (typeof candidate === "string") {
    try {
      candidate = JSON.parse(candidate);
    } catch {
      return undefined;
    }
  }
  if (
    typeof candidate === "object" &&
    candidate !== null &&
    "mappings" in candidate &&
    typeof candidate.mappings === "string"
  ) {
    return /** @type {InputSourceMap} */ (candidate);
  }
  return undefined;
}

/**
 * Dev-only webpack/Turbopack loader for Next.js: parses TSX/JSX with Babel's syntax
 * plugins (no TypeScript stripping — SWC still compiles the output) and stamps
 * `data-source` on host elements. `withAnnotate` only registers it for `next dev`;
 * it also refuses to transform under a production NODE_ENV in case it is wired by hand.
 *
 * @this {LoaderContext}
 * @param {string} source
 * @param {unknown} [inputMap]
 */
function annotateSourceLoader(source, inputMap) {
  const callback = this.async();
  const filename = this.resourcePath;
  const caller = { name: "repo-annotate-next-loader", isDev: true };

  if (!sourcePlugin.isEnabled(caller) || !source.includes("<")) {
    callback(null, source, inputMap);
    return;
  }

  const options = this.getOptions();
  const isTsx = filename.endsWith(".tsx");

  babel
    .transformAsync(source, {
      filename,
      babelrc: false,
      configFile: false,
      caller,
      sourceMaps: true,
      inputSourceMap: toInputSourceMap(inputMap),
      retainLines: true,
      plugins: [
        isTsx
          ? [require.resolve("@babel/plugin-syntax-typescript"), { isTSX: true }]
          : require.resolve("@babel/plugin-syntax-jsx"),
        [sourcePlugin, { root: options.root, elements: "host" }],
      ],
    })
    .then(
      (result) => callback(null, result?.code ?? source, result?.map ?? inputMap),
      (error) => callback(error instanceof Error ? error : new Error(String(error))),
    );
}

module.exports = annotateSourceLoader;
