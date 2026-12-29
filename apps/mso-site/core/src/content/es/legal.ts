import { placeholder } from "../placeholder";
import type { LegalDocument } from "../types";
import { company } from "./company";

export const privacyPolicy: LegalDocument = {
  title: "Política de privacidad",
  sections: [
    {
      heading: "Quién es responsable",
      body: [
        placeholder(
          "Responsable del tratamiento",
          "Nombre registrado, dirección y contacto para privacidad.",
        ),
      ],
    },
    {
      heading: "Qué recoge el formulario de contacto",
      body: [
        "Tu nombre, tu dirección de correo electrónico y tu mensaje, y tu empresa, el servicio que te interesa y tu presupuesto si decides indicarlos.",
        "El formulario también registra cuándo diste tu consentimiento y qué versión de esta política se aplicaba.",
      ],
    },
    {
      heading: "Para qué se usan",
      body: [
        `${company.name} usa estos datos para responder a tu consulta. No se usan para marketing a menos que aceptes eso por separado.`,
        placeholder(
          "Base legal",
          "La base del tratamiento según las leyes que apliquen.",
        ),
      ],
    },
    {
      heading: "Cuánto tiempo se conservan",
      body: [
        "Las consultas se eliminan de la base de datos del sitio después de 12 meses.",
      ],
    },
    {
      heading: "Quién más los trata",
      body: [
        "El sitio está alojado en Vercel, las consultas se guardan en una base de datos Neon y el correo se envía con Resend.",
        placeholder(
          "Transferencias",
          "Dónde procesan datos estos proveedores y qué garantías hay.",
        ),
      ],
    },
    {
      heading: "Protección contra spam",
      body: [
        "Para limitar envíos repetidos, el sitio guarda códigos de un solo sentido derivados de tu dirección de red y de tu correo hasta dos días. Tu dirección de red no se guarda junto con tu consulta.",
      ],
    },
    {
      heading: "Analítica",
      body: [
        "Si la analítica está activada, el sitio pregunta primero y solo la carga cuando aceptas. Puedes cambiar tu elección en cualquier momento desde el enlace al pie de cada página.",
      ],
    },
    {
      heading: "Tus derechos",
      body: [
        placeholder(
          "Tus derechos",
          "Cómo pedir acceso, rectificación o supresión, y cómo reclamar.",
        ),
      ],
    },
  ],
};

export const legalNotice: LegalDocument = {
  title: "Aviso legal",
  sections: [
    {
      heading: "Datos de la empresa",
      body: [
        placeholder(
          "Datos de la empresa",
          "Nombre registrado, número de registro, dirección y número fiscal.",
        ),
      ],
    },
    { heading: "Contacto", body: [company.email, company.phone] },
    {
      heading: "Responsable del contenido",
      body: [placeholder("Persona responsable")],
    },
    {
      heading: "Condiciones de uso",
      body: [
        placeholder(
          "Condiciones de uso",
          "Responsabilidad, enlaces a otros sitios y derechos sobre el contenido.",
        ),
      ],
    },
  ],
};