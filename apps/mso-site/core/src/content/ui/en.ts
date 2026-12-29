/** Every string that lives in the API layer today, keyed for locale lookup. */
export const uiEn = {
  hero: {
    headline: "Let's build the thing your work is missing.",
    lead: "Mobile apps, web apps, AI automation and bespoke systems, designed and built to fit the way you already work.",
  },
  closing: {
    heading: "Got a piece that doesn't fit?",
    text: "Tell us which one. We'll work out what goes there.",
  },
  cta: {
    startProject: "Start a project",
    seeHowWeWork: "See how we work",
  },
  nav: {
    services: "Services",
    work: "Work",
    process: "Process",
    about: "About",
    faq: "FAQ",
  },
  shell: {
    skipToContent: "Skip to content",
    menu: "Menu",
    mainNav: "Main",
    previewRibbon:
      "Private preview with placeholder content. The contact form is a demo: it checks your answers, then stores and sends nothing.",
    privacyPolicy: "Privacy policy",
    legalNotice: "Legal notice",
    analyticsChoice: "Analytics choice",
    shareImageAlt: "Malusi Solutions toy blocks",
  },
  languageSwitcher: {
    label: "Language",
  },
  analytics: {
    bannerLabel: "Analytics",
    prompt:
      "May we count visits and clicks, to see which pages help? Nothing you type is recorded. See the",
    granted: "Yes, count me",
    denied: "No thanks",
  },
  servicesOverview: {
    heading: "What shall we make?",
  },
  processPath: {
    heading: "How we play it",
    detailLink: "Each step in detail",
  },
  work: {
    selectedSrOnly: "Selected work",
    seeFull: "See the work in full",
    pageTitle: "Selected work.",
    pageLead: "Who it was for, what was built, and what changed.",
    founderHeading: "Work our founder has built",
  },
  testimonials: {
    srOnly: "What clients say",
  },
  faq: {
    previewHeading: "Good questions",
    allQuestions: (count: number) => `All ${count} questions`,
    srOnly: "Questions and answers",
    pageTitle: "Good questions.",
    pageLead: "The ones that come up before any project. Yours isn't here? Ask it when you write.",
  },
  about: {
    pageTitle: "Who you'd be building with.",
    pageLead:
      "An IT services firm that makes mobile apps, web apps, AI automation and bespoke systems.",
    companyHeading: "The company",
  },
  services: {
    pageTitle: "Four kinds of thing we make.",
    pageLead:
      "Pick the one that sounds like your problem. If it's a bit of two, say so and we'll sort it out together.",
    goodFitWhen: "A good fit when",
    soundFamiliar: "Sound familiar?",
    inTheBox: "In the box",
    otherServices: "Other services",
    breadcrumb: "Services",
    breadcrumbNav: "Breadcrumb",
  },
  process: {
    pageTitle: "How we play it, step by step.",
    pageLead: "Five steps. Each one ends with something you can hold us to.",
    resultPrefix: "You end up with",
  },
  contact: {
    pageTitle: "What are we building?",
    pageLead: "Half an idea is a fine place to start.",
    directHeading: "Rather talk directly?",
    replyWithin: "We reply within:",
    formClosedHeading: "The form is closed for now.",
    formClosedLead: "Please get in touch directly instead:",
    formTitle: "Project enquiry",
    noscript: "The form needs JavaScript. You can reach us directly instead:",
    summaryOne: "1 answer needs another look.",
    summaryMany: (count: number) => `${count} answers need another look.`,
    fields: {
      name: "Name",
      email: "Email",
      company: "Company",
      service: "What do you need?",
      budget: "Budget",
      message: "Your project",
      optional: "(optional)",
      serviceDefault: "Not sure yet",
      budgetDefault: "Choose a range",
      messageHint: (max: number) =>
        `What's slowing you down, and who it affects. Up to ${max.toLocaleString("en")} characters.`,
      honeypot: "Leave this empty",
      consent: (company: string) =>
        `${company} may use these details to reply to this enquiry, as described in the privacy policy.`,
      privacyOpensNewTab: "(opens in a new tab)",
    },
    send: "Send enquiry",
    sending: "Sending…",
    sendingStatus: "Sending your enquiry",
    sendAnother: "Send another",
    done: {
      demoNotice: "Demo: nothing was sent or saved.",
      demoHeading: "This is where your confirmation would be.",
      thanks: (name: string) => `Thanks, ${name.trim()}. We have your enquiry.`,
      demoLead: "Your answers passed every check. On the live site, a",
      liveLead: "A",
      personReads: (email: string) => `person reads it and replies to ${email.trim()}.`,
    },
    failures: {
      rateLimited: (minutes: number) =>
        `That's several enquiries in a short time. Please try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      challengeFailed: "The spam check didn't go through. Please complete it again, then send.",
      rejected: "This page is out of date. Copy your message, reload the page and try again.",
      unavailable:
        "Your enquiry didn't get through, and that's our fault. Your answers are still here, so you can try again or reach us directly:",
      network:
        "We couldn't tell whether your enquiry arrived. Check your connection and send it again. We'll only count it once. Or reach us directly:",
      turnstileUnavailable:
        "The spam check isn't working, so the form can't be sent. Copy your message, reload the page and try again, or reach us directly:",
    },
    errors: {
      name_required: "Enter your name.",
      name_too_long: "Use 120 characters or fewer.",
      name_plain: "Keep this to one line of plain text.",
      email_required: "Enter your email address.",
      email_invalid: "Enter an email address in the format name@example.com.",
      email_too_long: "Use 254 characters or fewer.",
      company_too_long: "Use 160 characters or fewer.",
      company_plain: "Keep this to one line of plain text.",
      service_invalid: "Choose one of the listed services.",
      budget_invalid: "Choose one of the listed ranges.",
      message_required: "Tell us what you need, even in one sentence.",
      message_too_long: (max: number) => `Use ${max.toLocaleString("en")} characters or fewer.`,
      message_plain: "Remove the hidden characters from this text.",
      consent_required: "Tick the box so we can use these details to reply.",
    },
  },
  emails: {
    confirmation: {
      subject: "We have your enquiry",
      preview: "We have your enquiry",
      thankYou: (company: string) => `Thanks for getting in touch. ${company} has your enquiry.`,
      willReply: "A person will read it and reply to this address.",
      ignoreIfNotYou: "If you didn't send an enquiry, you can ignore this email.",
    },
  },
  notFound: {
    title: "Page not found",
    heading: "That piece isn't in the box.",
    lead: "The page doesn't exist, or it has moved. Try the menu, or start from the beginning.",
    backHome: "Back to the home page",
  },
  error: {
    heading: "Something came loose.",
    lead: "This page didn't load properly. Trying again often fixes it.",
    tryAgain: "Try again",
    globalTitle: "Something went wrong",
    globalLead: "The site didn't load properly. Trying again often fixes it.",
  },
  copy: {
    draftSuffix: "Malusi to confirm",
    placeholderSuffix: "to be supplied",
  },
  metadata: {
    defaultTitle: (company: string) => `${company}: software that fits the way you work`,
    contactTitle: "Start a project",
    contactDescription:
      "Tell Malusi Solutions what you need. Half an idea is a fine place to start.",
    aboutTitle: "About",
    aboutDescription: "Who runs Malusi Solutions, where it is, and who it works with.",
    workTitle: "Work",
    workDescription: "Projects, who they were for, and what changed.",
    faqTitle: "Questions",
    faqDescription: "Cost, timing, ownership and what happens after launch.",
    servicesTitle: "Services",
    servicesDescription:
      "Mobile apps, web apps, AI automation and bespoke systems: what each one is for, and when it fits.",
    processTitle: "Process",
    processDescription: "Five steps from the first conversation to a system people rely on.",
    privacyDescription: "What this website collects, why, and how long it is kept.",
    legalDescription: "Who publishes this website, and on what terms.",
    privacyVersion: (version: string) => `Version ${version}`,
  },
} as const;

/** Widen English literals to `string` so other locales can satisfy the shape. */
type Widen<T> = T extends (...args: infer A) => infer R
  ? (...args: A) => R
  : T extends readonly (infer U)[]
    ? readonly Widen<U>[]
    : T extends object
      ? { readonly [K in keyof T]: Widen<T[K]> }
      : T extends string
        ? string
        : T;

export type UiDictionary = Widen<typeof uiEn>;
