import { placeholder } from "../placeholder";
import type { Testimonial } from "../types";

const emptyTestimonial = (id: string): Testimonial => ({
  id,
  quote: placeholder(
    "Testimonio",
    "Dos o tres frases de un cliente, publicadas con su permiso.",
  ),
  person: placeholder("Nombre"),
  role: placeholder("Cargo y empresa"),
});

export const testimonials: readonly Testimonial[] = [
  emptyTestimonial("testimonial-1"),
  emptyTestimonial("testimonial-2"),
];