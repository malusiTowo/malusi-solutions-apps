import type { UiDictionary } from "./en";

export const uiEs = {
  hero: {
    headline: "Construyamos lo que le falta a tu trabajo.",
    lead: "Apps móviles, aplicaciones web, automatización con IA y sistemas a medida, diseñados y construidos para adaptarse a tu forma de trabajar.",
  },
  closing: {
    heading: "¿Hay una pieza que no encaja?",
    text: "Cuéntanos cuál. Encontraremos lo que va ahí.",
  },
  cta: {
    startProject: "Empezar un proyecto",
    seeHowWeWork: "Descubre cómo trabajamos",
  },
  nav: {
    services: "Servicios",
    work: "Proyectos",
    process: "Proceso",
    about: "Nosotros",
    faq: "Preguntas frecuentes",
  },
  shell: {
    skipToContent: "Ir al contenido",
    menu: "Menú",
    mainNav: "Principal",
    previewRibbon:
      "Vista previa privada con contenido provisional. El formulario de contacto es una demo: comprueba tus respuestas y no guarda ni envía nada.",
    privacyPolicy: "Política de privacidad",
    legalNotice: "Aviso legal",
    analyticsChoice: "Preferencia de analítica",
    shareImageAlt: "Bloques de juguete de Malusi Solutions",
  },
  languageSwitcher: {
    label: "Idioma",
  },
  analytics: {
    bannerLabel: "Analítica",
    prompt:
      "¿Podemos contar visitas y clics para ver qué páginas ayudan? No se registra lo que escribes. Consulta la política de privacidad.",
    granted: "Sí, contar",
    denied: "No, gracias",
  },
  servicesOverview: {
    heading: "¿Qué vamos a hacer?",
  },
  processPath: {
    heading: "Cómo lo hacemos",
    detailLink: "Cada paso en detalle",
  },
  work: {
    selectedSrOnly: "Proyectos seleccionados",
    seeFull: "Ver todos los proyectos",
    pageTitle: "Proyectos seleccionados.",
    pageLead: "Para quién fue, qué se construyó y qué cambió.",
    founderHeading: "Proyectos que ha construido nuestro fundador",
  },
  testimonials: {
    srOnly: "Lo que dicen los clientes",
  },
  faq: {
    previewHeading: "Buenas preguntas",
    allQuestions: (count: number) => `Las ${count} preguntas`,
    srOnly: "Preguntas y respuestas",
    pageTitle: "Buenas preguntas.",
    pageLead:
      "Las que surgen antes de cualquier proyecto. ¿No está la tuya? Pregúntala cuando escribas.",
  },
  about: {
    pageTitle: "Con quién construirías.",
    pageLead:
      "Una empresa de servicios informáticos que hace apps móviles, aplicaciones web, automatización con IA y sistemas a medida.",
    companyHeading: "La empresa",
  },
  services: {
    pageTitle: "Cuatro tipos de cosas que hacemos.",
    pageLead:
      "Elige la que encaje con tu problema. Si es un poco de dos, dilo y lo afinamos juntos.",
    goodFitWhen: "Encaja bien cuando",
    soundFamiliar: "¿Te suena?",
    inTheBox: "Qué incluye",
    otherServices: "Otros servicios",
    breadcrumb: "Servicios",
    breadcrumbNav: "Ruta de navegación",
  },
  process: {
    pageTitle: "Cómo lo hacemos, paso a paso.",
    pageLead: "Cinco pasos. Cada uno termina con algo con lo que puedes exigirnos.",
    resultPrefix: "Terminas con",
  },
  contact: {
    pageTitle: "¿Qué vamos a construir?",
    pageLead: "Media idea es un buen punto de partida.",
    directHeading: "¿Prefieres hablar directamente?",
    replyWithin: "Respondemos en:",
    formClosedHeading: "El formulario está cerrado por ahora.",
    formClosedLead: "Contacta con nosotros directamente:",
    formTitle: "Consulta de proyecto",
    noscript: "El formulario necesita JavaScript. Puedes contactarnos directamente:",
    summaryOne: "1 respuesta necesita otra revisión.",
    summaryMany: (count: number) => `${count} respuestas necesitan otra revisión.`,
    fields: {
      name: "Nombre",
      email: "Correo electrónico",
      company: "Empresa",
      service: "¿Qué necesitas?",
      budget: "Presupuesto",
      message: "Tu proyecto",
      optional: "(opcional)",
      serviceDefault: "Aún no lo sé",
      budgetDefault: "Elige un rango",
      messageHint: (max: number) =>
        `Qué te frena y a quién afecta. Hasta ${max.toLocaleString("es")} caracteres.`,
      honeypot: "Déjalo vacío",
      consent: (company: string) =>
        `${company} puede usar estos datos para responder a esta consulta, como se describe en la política de privacidad.`,
      privacyOpensNewTab: "(se abre en una pestaña nueva)",
    },
    send: "Enviar consulta",
    sending: "Enviando…",
    sendingStatus: "Enviando tu consulta",
    sendAnother: "Enviar otra",
    done: {
      demoNotice: "Demo: no se envió ni guardó nada.",
      demoHeading: "Aquí iría tu confirmación.",
      thanks: (name: string) => `Gracias, ${name.trim()}. Hemos recibido tu consulta.`,
      demoLead: "Tus respuestas pasaron todas las comprobaciones. En el sitio en vivo, una",
      liveLead: "Una",
      personReads: (email: string) => `persona la lee y responde a ${email.trim()}.`,
    },
    failures: {
      rateLimited: (minutes: number) =>
        `Varias consultas en poco tiempo. Inténtalo de nuevo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
      challengeFailed: "La comprobación antispam no se completó. Hazla de nuevo y envía.",
      rejected:
        "Esta página está desactualizada. Copia tu mensaje, recarga la página e inténtalo de nuevo.",
      unavailable:
        "Tu consulta no llegó, y es culpa nuestra. Tus respuestas siguen aquí: inténtalo de nuevo o contáctanos directamente:",
      network:
        "No pudimos confirmar si llegó tu consulta. Comprueba la conexión y envía de nuevo; solo la contaremos una vez. O contáctanos directamente:",
      turnstileUnavailable:
        "La comprobación antispam no funciona; el formulario no se puede enviar. Copia tu mensaje, recarga la página e inténtalo de nuevo, o contáctanos directamente:",
    },
    errors: {
      name_required: "Escribe tu nombre.",
      name_too_long: "Máximo 120 caracteres.",
      name_plain: "Una sola línea de texto plano.",
      email_required: "Escribe tu correo electrónico.",
      email_invalid: "Usa un correo con el formato nombre@ejemplo.com.",
      email_too_long: "Máximo 254 caracteres.",
      company_too_long: "Máximo 160 caracteres.",
      company_plain: "Una sola línea de texto plano.",
      service_invalid: "Elige uno de los servicios de la lista.",
      budget_invalid: "Elige uno de los rangos de la lista.",
      message_required: "Cuéntanos qué necesitas, aunque sea en una frase.",
      message_too_long: (max: number) => `Máximo ${max.toLocaleString("es")} caracteres.`,
      message_plain: "Quita los caracteres ocultos de este texto.",
      consent_required: "Marca la casilla para que podamos usar estos datos para responder.",
    },
  },
  emails: {
    confirmation: {
      subject: "Hemos recibido tu consulta",
      preview: "Hemos recibido tu consulta",
      thankYou: (company: string) => `Gracias por escribir. ${company} tiene tu consulta.`,
      willReply: "Una persona la leerá y responderá a esta dirección.",
      ignoreIfNotYou: "Si no enviaste una consulta, ignora este correo.",
    },
  },
  notFound: {
    title: "Página no encontrada",
    heading: "Esa pieza no está en la caja.",
    lead: "La página no existe o se ha movido. Prueba el menú o vuelve al inicio.",
    backHome: "Volver al inicio",
  },
  error: {
    heading: "Algo se ha soltado.",
    lead: "Esta página no cargó bien. Intentarlo de nuevo suele arreglarlo.",
    tryAgain: "Intentar de nuevo",
    globalTitle: "Algo salió mal",
    globalLead: "El sitio no cargó bien. Intentarlo de nuevo suele arreglarlo.",
  },
  copy: {
    draftSuffix: "Malusi debe confirmar",
    placeholderSuffix: "por proporcionar",
  },
  metadata: {
    defaultTitle: (company: string) => `${company}: software que encaja con tu forma de trabajar`,
    contactTitle: "Empezar un proyecto",
    contactDescription:
      "Cuéntale a Malusi Solutions qué necesitas. Media idea es un buen punto de partida.",
    aboutTitle: "Nosotros",
    aboutDescription: "Quién dirige Malusi Solutions, dónde está y con quién trabaja.",
    workTitle: "Proyectos",
    workDescription: "Proyectos, para quién fueron y qué cambió.",
    faqTitle: "Preguntas",
    faqDescription: "Coste, plazos, propiedad y qué pasa después del lanzamiento.",
    servicesTitle: "Servicios",
    servicesDescription:
      "Apps móviles, aplicaciones web, automatización con IA y sistemas a medida: para qué sirven y cuándo encajan.",
    processTitle: "Proceso",
    processDescription:
      "Cinco pasos desde la primera conversación hasta un sistema en el que confías.",
    privacyDescription: "Qué recoge este sitio, por qué y cuánto tiempo se conserva.",
    legalDescription: "Quién publica este sitio y en qué términos.",
    privacyVersion: (version: string) => `Versión ${version}`,
  },
} satisfies UiDictionary;
