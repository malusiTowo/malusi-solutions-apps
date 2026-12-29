// @ts-check
// CommonJS with JSDoc types: Babel (Metro) and Turbopack's loader runner load this with
// require() in plain Node, and workspace packages here have no build step to emit JS.
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ATTRIBUTE = "data-source";

/**
 * @typedef {object} AnnotateBabelOptions
 * @property {string} [root] Directory paths are made relative to. Defaults to the
 *   nearest ancestor holding `pnpm-workspace.yaml`.
 * @property {"host" | "all"} [elements] `host` tags only lowercase (DOM) elements, as
 *   the web transform does. `all` (default) tags components too — React Native has no
 *   host tags in JSX, and the native overlay reads the prop off the fiber tree.
 */

/**
 * @typedef {object} PluginState
 * @property {boolean} enabled
 * @property {string | null} relativeFile
 * @property {import("@babel/core").BabelFile} file
 * @property {AnnotateBabelOptions} opts
 */

/** @type {Map<string, string>} */
const workspaceRoots = new Map();

/**
 * @param {string} start
 * @returns {string}
 */
function findWorkspaceRoot(start) {
  const cached = workspaceRoots.get(start);
  if (cached !== undefined) return cached;
  let current = path.resolve(start);
  let found = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(current, "pnpm-workspace.yaml"))) {
      found = current;
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  workspaceRoots.set(start, found);
  return found;
}

/**
 * Fail closed: only a caller that says it is building for development (Metro's
 * `isDev`, the Next loader) gets tags, and never under a production NODE_ENV/BABEL_ENV
 * or on Vercel.
 *
 * @param {import("@babel/core").TransformCaller | undefined} caller
 * @returns {boolean}
 */
function isEnabled(caller) {
  const env = process.env;
  if (env.NODE_ENV === "production" || env.BABEL_ENV === "production") return false;
  if (env.VERCEL || env.VERCEL_ENV) return false;
  return /** @type {{ isDev?: unknown } | undefined} */ (caller)?.isDev === true;
}

/**
 * Repo-relative, forward-slash path for `filename`, or `null` when the file should not
 * be tagged (dependencies, or anything outside the root).
 *
 * @param {string} root
 * @param {string | null | undefined} filename
 * @returns {string | null}
 */
function toRelativeFile(root, filename) {
  if (!filename || !path.isAbsolute(filename)) return null;
  const rel = path.relative(root, filename);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  const segments = rel.split(path.sep);
  if (segments.includes("node_modules")) return null;
  return segments.join("/");
}

const SKIPPED_NAMES = /^(Fragment|StrictMode|Suspense|Profiler)$|(Provider|Consumer)$/;

/**
 * @param {import("@babel/types").JSXOpeningElement["name"]} name
 * @param {"host" | "all"} elements
 * @returns {boolean}
 */
function shouldTag(name, elements) {
  if (name.type === "JSXIdentifier") {
    if (/^[a-z]/.test(name.name)) return true;
    return elements === "all" && !SKIPPED_NAMES.test(name.name);
  }
  if (name.type === "JSXMemberExpression") {
    return elements === "all" && !SKIPPED_NAMES.test(name.property.name);
  }
  return false;
}

/**
 * Stamps `data-source="path/to/file.tsx:line"` on JSX elements in development builds.
 * The attribute is inserted first, so an explicit or spread `data-source` (a component
 * forwarding its caller's location) wins over the element's own.
 *
 * @param {import("@babel/core").ConfigAPI & { types: typeof import("@babel/core").types }} api
 * @param {AnnotateBabelOptions} options
 * @returns {import("@babel/core").PluginObj<PluginState>}
 */
function repoAnnotateSource(api, options) {
  api.assertVersion(7);
  const t = api.types;
  const elements = options.elements ?? "all";

  return {
    name: "repo-annotate-source",
    pre(file) {
      this.enabled = isEnabled(file.opts.caller);
      if (!this.enabled) {
        this.relativeFile = null;
        return;
      }
      const filename = file.opts.filename;
      const root = options.root
        ? path.resolve(options.root)
        : findWorkspaceRoot(filename ? path.dirname(filename) : process.cwd());
      this.relativeFile = toRelativeFile(root, filename);
    },
    visitor: {
      JSXOpeningElement(nodePath, state) {
        if (!state.enabled || state.relativeFile === null) return;
        const node = nodePath.node;
        const line = node.loc?.start.line;
        if (line === undefined || !shouldTag(node.name, elements)) return;
        const alreadyTagged = node.attributes.some(
          (attribute) =>
            attribute.type === "JSXAttribute" &&
            attribute.name.type === "JSXIdentifier" &&
            attribute.name.name === ATTRIBUTE,
        );
        if (alreadyTagged) return;
        node.attributes.unshift(
          t.jsxAttribute(
            t.jsxIdentifier(ATTRIBUTE),
            t.stringLiteral(`${state.relativeFile}:${line}`),
          ),
        );
      },
    },
  };
}

module.exports = repoAnnotateSource;
module.exports.default = repoAnnotateSource;
module.exports.isEnabled = isEnabled;
module.exports.toRelativeFile = toRelativeFile;
module.exports.ATTRIBUTE = ATTRIBUTE;
