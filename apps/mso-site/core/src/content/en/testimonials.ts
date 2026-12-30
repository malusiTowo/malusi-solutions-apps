import { placeholder } from "../placeholder";
import type { Testimonial } from "../types";

const emptyTestimonial = (id: string): Testimonial => ({
  id,
  quote: placeholder(
    "Testimonial",
    "Two or three sentences from a client, published with permission.",
  ),
  person: placeholder("Name"),
  role: placeholder("Role and company"),
});

export const testimonials: readonly Testimonial[] = [
  emptyTestimonial("testimonial-1"),
  emptyTestimonial("testimonial-2"),
];
