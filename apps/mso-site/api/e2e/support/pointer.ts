/**
 * Runs in the page, for the recordings only: a cursor that follows the mouse and a
 * label for special keys. Neither takes clicks or focus.
 */
export const showPointer = () => {
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  const cursor = document.createElement("div");
  cursor.style.cssText =
    "position:absolute;left:-40px;top:-40px;width:22px;height:22px;margin:-11px;border-radius:50%;" +
    "background:rgb(40 16 79/.35);border:2px solid #fff;box-shadow:0 0 0 2px #28104f;transition:scale .12s";
  const key = document.createElement("div");
  key.style.cssText =
    "position:absolute;left:50%;bottom:24px;translate:-50%;padding:8px 18px;border-radius:12px;" +
    "background:#28104f;color:#fff;font:600 20px sans-serif;opacity:0;transition:opacity .15s";
  layer.append(cursor, key);

  const show = () => document.documentElement.append(layer);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show);
  else show();

  window.addEventListener(
    "pointermove",
    (event) => {
      cursor.style.left = `${event.clientX}px`;
      cursor.style.top = `${event.clientY}px`;
    },
    true,
  );
  window.addEventListener("pointerdown", () => (cursor.style.scale = "0.7"), true);
  window.addEventListener("pointerup", () => (cursor.style.scale = "1"), true);
  let hide: ReturnType<typeof setTimeout>;
  window.addEventListener(
    "keydown",
    (event) => {
      const typing =
        event.target instanceof HTMLTextAreaElement ||
        (event.target instanceof HTMLInputElement && event.target.type !== "checkbox");
      if (event.key.length === 1 && (typing || event.key !== " ")) return;
      key.textContent = event.key === " " ? "Space" : event.key;
      key.style.opacity = "1";
      clearTimeout(hide);
      hide = setTimeout(() => (key.style.opacity = "0"), 1000);
    },
    true,
  );
};
