/**
 * Runs in the page, for the recordings only: a cursor that follows the pointer and a
 * label for the key just pressed. Neither takes clicks or focus.
 */
export const showPointer = () => {
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  const cursor = document.createElement("div");
  cursor.style.cssText =
    "position:absolute;left:-40px;top:-40px;width:24px;height:24px;margin:-12px;border-radius:50%;" +
    "background:rgb(255 255 255/.45);border:2px solid #fff;box-shadow:0 0 0 2px #120806;transition:scale .12s";
  const key = document.createElement("div");
  key.style.cssText =
    "position:absolute;left:50%;bottom:24px;translate:-50%;padding:8px 18px;border-radius:12px;" +
    "background:#120806;color:#fff;border:2px solid #fff;font:600 20px sans-serif;opacity:0";
  layer.append(cursor, key);

  const show = () => document.documentElement.append(layer);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show);
  else show();

  const follow = (event: PointerEvent) => {
    cursor.style.left = `${event.clientX}px`;
    cursor.style.top = `${event.clientY}px`;
  };
  const press = (event: PointerEvent) => {
    follow(event);
    cursor.style.scale = "0.65";
  };
  window.addEventListener("pointermove", follow, true);
  window.addEventListener("pointerdown", press, true);
  window.addEventListener("pointerup", () => (cursor.style.scale = "1"), true);

  let hide: ReturnType<typeof setTimeout>;
  const names: Record<string, string> = { ArrowLeft: "←", ArrowRight: "→" };
  const name = (event: KeyboardEvent) => {
    key.textContent = `${event.shiftKey ? "Shift + " : ""}${names[event.key] ?? event.key}`;
    key.style.opacity = "1";
    clearTimeout(hide);
    hide = setTimeout(() => (key.style.opacity = "0"), 1000);
  };
  window.addEventListener("keydown", name, true);
};
