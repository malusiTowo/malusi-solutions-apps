import type { Service } from "../types";

export const services: readonly Service[] = [
  {
    slug: "mobile-apps",
    name: "Apps móviles",
    noun: "una app móvil",
    summary:
      "Apps para iOS y Android, para quien hace su trabajo o sus compras desde el móvil.",
    headline: "Lleva el trabajo al bolsillo de la gente.",
    intro:
      "Una app móvil merece la pena cuando la necesitas a menudo, en movimiento, o con la cámara, la ubicación y las notificaciones del teléfono a mano.",
    fits: [
      "Tus clientes o tu equipo hacen el trabajo desde el móvil",
      "Tiene que seguir funcionando cuando la señal se cae",
      "Tu web móvil ya no basta",
    ],
    includes: [
      {
        title: "Flujos de usuario",
        detail: "Para qué abren la app y el camino más corto para lograrlo.",
      },
      {
        title: "Diseño de interfaz",
        detail: "Pantallas pensadas para el pulgar, pantallas pequeñas y luz del día.",
      },
      {
        title: "Build para iOS y Android",
        detail: "Un solo producto que se comporta bien en ambos.",
      },
      {
        title: "Publicación en tiendas",
        detail: "Fichas, revisión y lanzamiento en las app stores.",
      },
    ],
  },
  {
    slug: "web-apps",
    name: "Aplicaciones web",
    noun: "una aplicación web",
    summary:
      "Portales, paneles y productos que corren en el navegador, para clientes, socios o equipo.",
    headline: "Dales a todos la misma puerta de entrada.",
    intro:
      "Una aplicación web encaja cuando varias personas comparten el trabajo: inician sesión, ven qué está al día y avanzan sin instalar nada.",
    fits: [
      "La gente necesita iniciar sesión y actuar, no solo leer",
      "Varios equipos dependen de la misma información",
      "Una hoja de cálculo se ha convertido en un sistema sin avisar",
    ],
    includes: [
      {
        title: "Roles y acceso",
        detail: "Quién puede ver qué y quién puede cambiarlo.",
      },
      {
        title: "Diseño de interfaz",
        detail: "Pantallas claras para quien las usa todo el día.",
      },
      {
        title: "Desarrollo de la aplicación",
        detail: "El front-end, el back-end y los datos detrás.",
      },
      {
        title: "Integraciones",
        detail: "Conexiones con las herramientas que quieres conservar.",
      },
    ],
  },
  {
    slug: "ai-automation",
    name: "Automatización con IA",
    noun: "automatización con IA",
    summary:
      "Leer, ordenar y mover información entre herramientas, con software y una persona al mando.",
    headline: "Delega el trabajo repetitivo. Quédate con las decisiones.",
    intro:
      "Parte del trabajo es leer, ordenar y copiar. El software puede encargarse y pasar lo que no esté claro a alguien que decide.",
    fits: [
      "El equipo copia los mismos datos entre herramientas",
      "Correos, formularios o documentos se acumulan esperando clasificación",
      "Las respuestas están enterradas en archivos que se buscan a mano",
    ],
    includes: [
      {
        title: "Revisión del flujo de trabajo",
        detail: "Dónde se va el tiempo ahora, paso a paso.",
      },
      {
        title: "Reglas o IA",
        detail: "Reglas simples cuando bastan, e IA solo cuando no.",
      },
      {
        title: "Integración",
        detail: "Conectado a las bandejas, archivos y herramientas que ya usas.",
      },
      {
        title: "Revisión humana",
        detail: "Los casos dudosos van a una persona, con el motivo visible.",
      },
    ],
  },
  {
    slug: "bespoke-systems",
    name: "Sistemas a medida",
    noun: "un sistema a medida",
    summary:
      "Software interno adaptado a un proceso que los productos estándar no encajan.",
    headline: "Software que encaja con tu forma de trabajar.",
    intro:
      "Cuando un proceso es propio de tu negocio, forzarlo a un producto estándar cuesta más de lo que ahorra. Un sistema a medida parte del proceso.",
    fits: [
      "Has superado las herramientas con las que empezaste",
      "Tu proceso no coincide con ningún producto que hayas probado",
      "Varias herramientas desconectadas deben actuar como una",
    ],
    includes: [
      {
        title: "Mapeo del proceso",
        detail: "Cómo ocurre el trabajo de verdad, excepciones incluidas.",
      },
      {
        title: "Diseño del sistema",
        detail: "Los datos, las reglas y quién es responsable de qué.",
      },
      {
        title: "Desarrollo y migración",
        detail: "El nuevo sistema, con tus datos existentes trasladados.",
      },
      {
        title: "Entrega",
        detail: "Documentación y formación para quien lo opera.",
      },
    ],
  },
];