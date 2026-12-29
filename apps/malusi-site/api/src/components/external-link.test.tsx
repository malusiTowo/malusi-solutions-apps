import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ExternalLink } from "./external-link";

const render = (url?: string) => renderToStaticMarkup(<ExternalLink label="Somewhere" url={url} />);

it("shows a plain label until the address is supplied", () => {
  expect(render()).toBe("<bdi>Somewhere</bdi>");
});

it("opens another site in a new tab, says so, and gives it no way back", () => {
  const html = render("https://a.test/");
  expect(html).toContain('target="_blank" rel="noopener noreferrer"');
  expect(html).toContain("opens in a new tab");
});

it("opens an email address in place", () => {
  expect(render("mailto:hello@a.test")).not.toContain("target");
});
