import type { ProcessStep } from "../types";

export const processSteps: readonly ProcessStep[] = [
  {
    name: "Descubrimiento",
    summary: "Acordar el problema, quién lo tiene y cómo se ve un buen resultado.",
    detail:
      "Hablamos con las personas que hacen el trabajo, revisamos las herramientas que usan ahora y anotamos lo que tiene que cambiar.",
    result: "Un brief breve al que puedes decir que sí o que no",
  },
  {
    name: "Diseño",
    summary: "Definir los flujos y las pantallas antes de construir nada.",
    detail:
      "Las tareas principales se convierten en pantallas que puedes recorrer haciendo clic, para que los problemas salgan a la luz cuando aún son baratos de corregir.",
    result: "Un diseño clicable de las tareas principales",
  },
  {
    name: "Desarrollo",
    summary: "Desarrollar en trozos pequeños que puedas abrir, usar y comentar.",
    detail:
      "Cada trozo está en un sitio donde puedes probarlo. Lo que descubres cambia lo que se construye después.",
    result: "Software que funciona, trozo a trozo",
  },
  {
    name: "Lanzamiento",
    summary: "Probar, migrar los datos y publicar.",
    detail:
      "Los datos existentes se migran y se comprueban, se enseña a las personas que lo van a operar y el lanzamiento tiene una vía de vuelta.",
    result: "El sistema terminado, en producción",
  },
  {
    name: "Soporte",
    summary: "Corregir, ajustar y ampliarlo cuando la gente ya depende de él.",
    detail:
      "El uso real siempre enseña algo. Los cambios se acuerdan, se prueban y se publican del mismo modo.",
    result: "Un sistema que sigue el ritmo del trabajo",
  },
];
