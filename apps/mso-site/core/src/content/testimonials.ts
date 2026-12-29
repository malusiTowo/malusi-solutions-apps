import { type Copy, placeholder } from "./placeholder";

/** Published with the client's permission only. */
export interface Testimonial {
  readonly id: string;
  readonly quote: Copy;
  readonly person: Copy;
  readonly role: Copy;
}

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
