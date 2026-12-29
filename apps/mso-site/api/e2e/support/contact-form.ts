import { randomUUID } from "node:crypto";
import { uiFor, contentFor, type Locale } from "@mso-site/core/content";
import type { Page } from "@playwright/test";
import { point } from "./test";

export const contactForm = (page: Page, locale: Locale = "en") => {
  const ui = uiFor(locale);
  const form = page.getByRole("form", { name: ui.contact.formTitle });
  return {
    form,
    name: form.getByLabel(ui.contact.fields.name, { exact: true }),
    email: form.getByLabel(ui.contact.fields.email, { exact: true }),
    service: form.getByLabel(ui.contact.fields.service),
    message: form.getByLabel(ui.contact.fields.message),
    consent: form.getByRole("checkbox"),
    send: form.getByRole("button", { name: new RegExp(`^${ui.contact.send.split("…")[0]}`) }),
  };
};

/** Type a complete enquiry the way a person would. Returns the address it used. */
export const fillEnquiry = async (
  page: Page,
  email = `${randomUUID()}@example.com`,
  locale: Locale = "en",
) => {
  const form = contactForm(page, locale);
  const mobile = contentFor(locale).services.find((service) => service.slug === "mobile-apps");
  await point(form.name);
  await form.name.pressSequentially("Thandi Nkosi", { delay: 35 });
  await point(form.email);
  await form.email.pressSequentially(email, { delay: 12 });
  await form.service.selectOption({ label: mobile?.name ?? "Mobile apps" });
  await point(form.message);
  await form.message.pressSequentially("We count stock on paper in three shops.", { delay: 20 });
  await point(form.consent);
  return email;
};
