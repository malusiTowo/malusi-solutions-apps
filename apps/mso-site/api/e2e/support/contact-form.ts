import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { point } from "./test";

export const contactForm = (page: Page) => {
  const form = page.getByRole("form", { name: "Project enquiry" });
  return {
    form,
    name: form.getByLabel("Name"),
    email: form.getByLabel("Email"),
    service: form.getByLabel("What do you need?"),
    message: form.getByLabel("Your project"),
    consent: form.getByRole("checkbox"),
    send: form.getByRole("button", { name: /^Send/ }),
  };
};

/** Type a complete enquiry the way a person would. Returns the address it used. */
export const fillEnquiry = async (page: Page, email = `${randomUUID()}@example.com`) => {
  const form = contactForm(page);
  await point(form.name);
  await form.name.pressSequentially("Thandi Nkosi", { delay: 35 });
  await point(form.email);
  await form.email.pressSequentially(email, { delay: 12 });
  await form.service.selectOption({ label: "Mobile apps" });
  await point(form.message);
  await form.message.pressSequentially("We count stock on paper in three shops.", { delay: 20 });
  await point(form.consent);
  return email;
};
