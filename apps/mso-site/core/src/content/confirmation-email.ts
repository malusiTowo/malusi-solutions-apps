import type { Locale } from "./locales";
import { reportMissingTranslation } from "./missing-translation";

/**
 * Fixed confirmation-email copy. Never includes anything the visitor typed, and never
 * promises a response time.
 */
export interface ConfirmationEmailCopy {
  readonly subject: string;
  readonly preview: string;
  readonly heading: string;
  readonly thanks: string;
  readonly next: string;
  readonly ignore: string;
  readonly signOff: string;
}

const en: ConfirmationEmailCopy = {
  subject: "Malusi Solutions has your enquiry",
  preview: "We have your enquiry",
  heading: "Got it.",
  thanks: "Thanks for getting in touch. Malusi Solutions has your enquiry.",
  next: "A person will read it and reply to this address.",
  ignore: "If you didn’t send an enquiry, you can ignore this email.",
  signOff: "— Malusi Solutions",
};

const fr: ConfirmationEmailCopy = {
  subject: "Malusi Solutions a bien reçu votre demande",
  preview: "Nous avons bien reçu votre demande",
  heading: "C’est noté.",
  thanks: "Merci de nous avoir contactés. Malusi Solutions a bien reçu votre demande.",
  next: "Une personne la lira et répondra à cette adresse.",
  ignore: "Si vous n’avez pas envoyé de demande, vous pouvez ignorer cet e-mail.",
  signOff: "— Malusi Solutions",
};

const es: ConfirmationEmailCopy = {
  subject: "Malusi Solutions ha recibido tu consulta",
  preview: "Hemos recibido tu consulta",
  heading: "Listo.",
  thanks: "Gracias por escribirnos. Malusi Solutions ha recibido tu consulta.",
  next: "Una persona la leerá y responderá a esta dirección.",
  ignore: "Si no enviaste una consulta, puedes ignorar este correo.",
  signOff: "— Malusi Solutions",
};

const zh: ConfirmationEmailCopy = {
  subject: "Malusi Solutions 已收到你的咨询",
  preview: "我们已收到你的咨询",
  heading: "收到了。",
  thanks: "感谢联系。Malusi Solutions 已收到你的咨询。",
  next: "会有人阅读，并回复到这个邮箱。",
  ignore: "如果你没有提交过咨询，可以忽略这封邮件。",
  signOff: "— Malusi Solutions",
};

const byLocale: Readonly<Record<Locale, ConfirmationEmailCopy>> = { en, fr, es, zh };

export const confirmationEmailCopy = (locale: Locale): ConfirmationEmailCopy => {
  const copy = byLocale[locale];
  if (copy) return copy;
  reportMissingTranslation(String(locale), "confirmationEmail");
  return en;
};

export const confirmationEmailText = (copy: ConfirmationEmailCopy): string =>
  [copy.heading, "", copy.thanks, copy.next, "", copy.ignore, "", copy.signOff].join("\n");
