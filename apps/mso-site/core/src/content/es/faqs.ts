import { placeholder } from "../placeholder";
import type { Faq } from "../types";

export const faqs: readonly Faq[] = [
  {
    id: "cost",
    question: "¿Cuánto cuesta un proyecto?",
    answer: [
      "Cada proyecto se presupuesta después de una primera conversación, cuando el alcance está claro. Lo que mueve el precio es cuántas pantallas y tipos de usuario hay, las integraciones necesarias y si hay que migrar datos existentes.",
      placeholder(
        "Modelo de precios",
        "Cómo funciona la tarificación más allá de la primera conversación.",
      ),
    ],
  },
  {
    id: "time",
    question: "¿Cuánto tiempo lleva?",
    answer: [
      "Depende del alcance. Tras el paso de descubrimiento recibirás un plan con hitos, y podrás probar partes que ya funcionan a medida que avanzamos.",
      placeholder(
        "Plazos habituales",
        "Qué decide el calendario con más detalle.",
      ),
    ],
  },
  {
    id: "existing",
    question: "¿Podéis trabajar con los sistemas que ya tenemos?",
    answer: [
      "Sí, cuando tiene sentido. Las herramientas y datos existentes se revisan en el descubrimiento, y el nuevo software se conecta con lo que quieras conservar.",
    ],
  },
  {
    id: "ownership",
    question: "¿Quién es dueño del código cuando está terminado?",
    answer: [
      placeholder(
        "Propiedad y licencias",
        "Propiedad, licencias y acceso a cuentas y tiendas.",
      ),
    ],
  },
  {
    id: "after",
    question: "¿Qué pasa después del lanzamiento?",
    answer: [
      placeholder(
        "Soporte tras el lanzamiento",
        "El soporte que se ofrece después del lanzamiento.",
      ),
    ],
  },
  {
    id: "start",
    question: "¿Qué necesitáis de nosotros para empezar?",
    answer: [
      "Una descripción breve del problema, las personas que hacen el trabajo hoy y alguien que pueda decidir. Media idea es un buen punto de partida.",
    ],
  },
];