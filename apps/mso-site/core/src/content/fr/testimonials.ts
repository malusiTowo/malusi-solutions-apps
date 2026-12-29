import { placeholder } from "../placeholder";
import type { Testimonial } from "../types";

const emptyTestimonial = (id: string): Testimonial => ({
  id,
  quote: placeholder(
    "Témoignage",
    "Deux ou trois phrases d'un client, publiées avec son accord.",
  ),
  person: placeholder("Nom"),
  role: placeholder("Rôle et entreprise"),
});

export const testimonials: readonly Testimonial[] = [
  emptyTestimonial("testimonial-1"),
  emptyTestimonial("testimonial-2"),
];