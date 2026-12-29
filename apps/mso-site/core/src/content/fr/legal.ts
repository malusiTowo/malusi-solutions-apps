import { placeholder } from "../placeholder";
import type { LegalDocument } from "../types";
import { company } from "./company";

export const privacyPolicy: LegalDocument = {
  title: "Politique de confidentialité",
  sections: [
    {
      heading: "Qui est responsable",
      body: [
        placeholder(
          "Responsable du traitement",
          "Raison sociale, adresse et contact pour les questions de confidentialité.",
        ),
      ],
    },
    {
      heading: "Ce que collecte le formulaire de contact",
      body: [
        "Votre nom, votre adresse e-mail et votre message, ainsi que votre entreprise, le service qui vous intéresse et votre budget si vous choisissez de les indiquer.",
        "Le formulaire enregistre également le moment où vous avez donné votre consentement et la version de cette politique qui s'appliquait.",
      ],
    },
    {
      heading: "À quoi ces données servent",
      body: [
        `${company.name} utilise ces informations pour répondre à votre demande. Elles ne sont pas utilisées pour du marketing, sauf si vous y consentez séparément.`,
        placeholder(
          "Base légale",
          "La base du traitement au regard des lois applicables.",
        ),
      ],
    },
    {
      heading: "Durée de conservation",
      body: [
        "Les demandes sont supprimées de la base de données du site après 12 mois.",
      ],
    },
    {
      heading: "Qui d'autre y a accès",
      body: [
        "Le site est hébergé par Vercel, les demandes sont stockées dans une base Neon et les e-mails sont envoyés par Resend.",
        placeholder(
          "Transferts",
          "Où ces prestataires traitent les données et les garanties en place.",
        ),
      ],
    },
    {
      heading: "Protection contre le spam",
      body: [
        "Pour limiter les envois répétés, le site conserve des codes à sens unique dérivés de votre adresse réseau et de votre adresse e-mail pendant jusqu'à deux jours. Votre adresse réseau n'est pas enregistrée avec votre demande.",
      ],
    },
    {
      heading: "Analytique",
      body: [
        "Si l'analytique est activée, le site demande d'abord votre accord et ne la charge que si vous acceptez. Vous pouvez modifier votre choix à tout moment via le lien en bas de chaque page.",
      ],
    },
    {
      heading: "Vos droits",
      body: [
        placeholder(
          "Vos droits",
          "Comment demander l'accès, la rectification ou la suppression, et comment déposer une réclamation.",
        ),
      ],
    },
  ],
};

export const legalNotice: LegalDocument = {
  title: "Mentions légales",
  sections: [
    {
      heading: "Informations sur l'entreprise",
      body: [
        placeholder(
          "Informations sur l'entreprise",
          "Raison sociale, numéro d'immatriculation, adresse et numéro fiscal.",
        ),
      ],
    },
    { heading: "Contact", body: [company.email, company.phone] },
    {
      heading: "Responsable du contenu",
      body: [placeholder("Personne responsable")],
    },
    {
      heading: "Conditions d'utilisation",
      body: [
        placeholder(
          "Conditions d'utilisation",
          "Responsabilité, liens vers d'autres sites et droits sur le contenu.",
        ),
      ],
    },
  ],
};