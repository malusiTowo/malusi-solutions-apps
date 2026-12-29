import type { UiDictionary } from "./en";

export const uiFr = {
  hero: {
    headline: "Construisons ce qui manque à votre activité.",
    lead: "Applications mobiles, applications web, automatisation par IA et systèmes sur mesure, conçus et réalisés pour s'adapter à votre façon de travailler.",
  },
  closing: {
    heading: "Une pièce qui ne s'emboîte pas ?",
    text: "Dites-nous laquelle. Nous trouverons ce qui va à cet endroit.",
  },
  cta: {
    startProject: "Démarrer un projet",
    seeHowWeWork: "Voir notre méthode",
  },
  nav: {
    services: "Services",
    work: "Réalisations",
    process: "Méthode",
    about: "À propos",
    faq: "FAQ",
  },
  shell: {
    skipToContent: "Aller au contenu",
    menu: "Menu",
    mainNav: "Principal",
    previewRibbon:
      "Aperçu privé avec contenu provisoire. Le formulaire de contact est une démo : il vérifie vos réponses, puis ne stocke ni n'envoie rien.",
    privacyPolicy: "Politique de confidentialité",
    legalNotice: "Mentions légales",
    analyticsChoice: "Choix analytique",
    shareImageAlt: "Blocs jouets Malusi Solutions",
  },
  languageSwitcher: {
    label: "Langue",
  },
  analytics: {
    bannerLabel: "Analytique",
    prompt:
      "Pouvons-nous compter les visites et les clics, pour voir quelles pages aident ? Rien de ce que vous saisissez n'est enregistré. Consultez la politique de confidentialité.",
    granted: "Oui, compter",
    denied: "Non merci",
  },
  servicesOverview: {
    heading: "Que fabriquons-nous ?",
  },
  processPath: {
    heading: "Notre façon de faire",
    detailLink: "Chaque étape en détail",
  },
  work: {
    selectedSrOnly: "Réalisations sélectionnées",
    seeFull: "Voir toutes les réalisations",
    pageTitle: "Réalisations sélectionnées.",
    pageLead: "Pour qui, ce qui a été construit et ce qui a changé.",
    founderHeading: "Réalisations de notre fondateur",
  },
  testimonials: {
    srOnly: "Ce que disent les clients",
  },
  faq: {
    previewHeading: "Bonnes questions",
    allQuestions: (count: number) => `Les ${count} questions`,
    srOnly: "Questions et réponses",
    pageTitle: "Bonnes questions.",
    pageLead:
      "Celles qui reviennent avant tout projet. La vôtre n'y est pas ? Posez-la quand vous nous écrivez.",
  },
  about: {
    pageTitle: "Avec qui vous construiriez.",
    pageLead:
      "Une société de services informatiques qui réalise des applications mobiles, des applications web, de l'automatisation par IA et des systèmes sur mesure.",
    companyHeading: "L'entreprise",
  },
  services: {
    pageTitle: "Quatre types de réalisations.",
    pageLead:
      "Choisissez celui qui ressemble à votre problème. Si c'est un peu les deux, dites-le et nous trancherons ensemble.",
    goodFitWhen: "Un bon choix quand",
    soundFamiliar: "Ça vous parle ?",
    inTheBox: "Dans le paquet",
    otherServices: "Autres services",
    breadcrumb: "Services",
    breadcrumbNav: "Fil d'Ariane",
  },
  process: {
    pageTitle: "Notre méthode, étape par étape.",
    pageLead: "Cinq étapes. Chacune se termine par quelque chose que vous pouvez nous tenir.",
    resultPrefix: "Vous obtenez",
  },
  contact: {
    pageTitle: "Qu'est-ce qu'on construit ?",
    pageLead: "Une demi-idée suffit pour commencer.",
    directHeading: "Plutôt en direct ?",
    replyWithin: "Nous répondons sous :",
    formClosedHeading: "Le formulaire est fermé pour le moment.",
    formClosedLead: "Contactez-nous directement :",
    formTitle: "Demande de projet",
    noscript: "Le formulaire nécessite JavaScript. Vous pouvez nous joindre directement :",
    summaryOne: "1 réponse à revoir.",
    summaryMany: (count: number) => `${count} réponses à revoir.`,
    fields: {
      name: "Nom",
      email: "E-mail",
      company: "Entreprise",
      service: "De quoi avez-vous besoin ?",
      budget: "Budget",
      message: "Votre projet",
      optional: "(facultatif)",
      serviceDefault: "Pas encore sûr",
      budgetDefault: "Choisir une fourchette",
      messageHint: (max: number) =>
        `Ce qui vous freine et qui est concerné. Jusqu'à ${max.toLocaleString("fr")} caractères.`,
      honeypot: "Laisser vide",
      consent: (company: string) =>
        `${company} peut utiliser ces informations pour répondre à cette demande, comme décrit dans la politique de confidentialité.`,
      privacyOpensNewTab: "(s'ouvre dans un nouvel onglet)",
    },
    send: "Envoyer la demande",
    sending: "Envoi…",
    sendingStatus: "Envoi de votre demande",
    sendAnother: "Envoyer une autre demande",
    done: {
      demoNotice: "Démo : rien n'a été envoyé ni enregistré.",
      demoHeading: "C'est ici que votre confirmation apparaîtrait.",
      thanks: (name: string) => `Merci, ${name.trim()}. Nous avons bien reçu votre demande.`,
      demoLead: "Vos réponses ont passé toutes les vérifications. Sur le site en production, une",
      liveLead: "Une",
      personReads: (email: string) => `personne la lit et répond à ${email.trim()}.`,
    },
    failures: {
      rateLimited: (minutes: number) =>
        `Plusieurs demandes en peu de temps. Réessayez dans ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      challengeFailed:
        "La vérification anti-spam n'a pas abouti. Complétez-la à nouveau, puis envoyez.",
      rejected:
        "Cette page n'est plus à jour. Copiez votre message, rechargez la page et réessayez.",
      unavailable:
        "Votre demande n'est pas passée, et c'est de notre côté. Vos réponses sont toujours là : réessayez ou contactez-nous directement :",
      network:
        "Nous n'avons pas pu confirmer la réception. Vérifiez votre connexion et renvoyez ; nous ne compterons qu'une fois. Ou contactez-nous directement :",
      turnstileUnavailable:
        "La vérification anti-spam ne fonctionne pas : le formulaire ne peut pas être envoyé. Copiez votre message, rechargez la page et réessayez, ou contactez-nous directement :",
    },
    errors: {
      name_required: "Indiquez votre nom.",
      name_too_long: "120 caractères maximum.",
      name_plain: "Une seule ligne de texte brut.",
      email_required: "Indiquez votre adresse e-mail.",
      email_invalid: "Saisissez une adresse au format nom@exemple.com.",
      email_too_long: "254 caractères maximum.",
      company_too_long: "160 caractères maximum.",
      company_plain: "Une seule ligne de texte brut.",
      service_invalid: "Choisissez l'un des services proposés.",
      budget_invalid: "Choisissez l'une des fourchettes proposées.",
      message_required: "Dites-nous ce dont vous avez besoin, même en une phrase.",
      message_too_long: (max: number) => `${max.toLocaleString("fr")} caractères maximum.`,
      message_plain: "Retirez les caractères cachés de ce texte.",
      consent_required:
        "Cochez la case pour que nous puissions utiliser ces informations pour répondre.",
    },
  },
  emails: {
    confirmation: {
      subject: "Nous avons reçu votre demande",
      preview: "Nous avons reçu votre demande",
      thankYou: (company: string) =>
        `Merci de nous avoir contactés. ${company} a bien reçu votre demande.`,
      willReply: "Une personne la lira et répondra à cette adresse.",
      ignoreIfNotYou: "Si vous n'avez pas envoyé de demande, ignorez cet e-mail.",
    },
  },
  notFound: {
    title: "Page introuvable",
    heading: "Cette pièce n'est pas dans la boîte.",
    lead: "La page n'existe pas ou a été déplacée. Essayez le menu ou revenez au début.",
    backHome: "Retour à l'accueil",
  },
  error: {
    heading: "Quelque chose s'est détaché.",
    lead: "Cette page ne s'est pas chargée correctement. Réessayer suffit souvent.",
    tryAgain: "Réessayer",
    globalTitle: "Un problème est survenu",
    globalLead: "Le site ne s'est pas chargé correctement. Réessayer suffit souvent.",
  },
  copy: {
    draftSuffix: "à confirmer par Malusi",
    placeholderSuffix: "à fournir",
  },
  metadata: {
    defaultTitle: (company: string) =>
      `${company} : des logiciels adaptés à votre façon de travailler`,
    contactTitle: "Démarrer un projet",
    contactDescription:
      "Dites à Malusi Solutions ce dont vous avez besoin. Une demi-idée suffit pour commencer.",
    aboutTitle: "À propos",
    aboutDescription: "Qui dirige Malusi Solutions, où elle se trouve et avec qui elle travaille.",
    workTitle: "Réalisations",
    workDescription: "Des projets, pour qui ils étaient et ce qui a changé.",
    faqTitle: "Questions",
    faqDescription: "Coût, délais, propriété et après le lancement.",
    servicesTitle: "Services",
    servicesDescription:
      "Applications mobiles, web, automatisation par IA et systèmes sur mesure : à quoi ils servent et quand ils conviennent.",
    processTitle: "Méthode",
    processDescription:
      "Cinq étapes de la première conversation à un système sur lequel on compte.",
    privacyDescription: "Ce que ce site collecte, pourquoi et combien de temps c'est conservé.",
    legalDescription: "Qui publie ce site et selon quelles conditions.",
    privacyVersion: (version: string) => `Version ${version}`,
  },
} satisfies UiDictionary;
