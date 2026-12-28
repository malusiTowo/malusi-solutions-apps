import type { APIRequestContext, APIResponse } from "@playwright/test";
import type { ErrorCollector } from "./problems";

const REQUEST_METHODS = ["fetch", "get", "post", "put", "patch", "delete", "head"] as const;

/** Wraps the `request` fixture so API calls answering 5xx are recorded too. */
export function guardRequest(
  request: APIRequestContext,
  collector: ErrorCollector,
): APIRequestContext {
  return new Proxy(request, {
    get(target, prop, receiver) {
      const value: unknown = Reflect.get(target, prop, receiver);
      if (typeof value !== "function") return value;
      const fn = value as (...args: unknown[]) => unknown;
      if (!(REQUEST_METHODS as ReadonlyArray<PropertyKey>).includes(prop)) return fn.bind(target);
      return async (...args: unknown[]) => {
        const res = (await fn.apply(target, args)) as APIResponse;
        if (res.status() >= 500) {
          const options = args[1] as { method?: string } | undefined;
          const method =
            prop === "fetch"
              ? (options?.method ?? "GET").toUpperCase()
              : String(prop).toUpperCase();
          collector.record({ kind: "http", status: res.status(), method, url: res.url() });
        }
        return res;
      };
    },
  });
}
