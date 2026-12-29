import { placeholder } from "../placeholder";
import type { Testimonial } from "../types";

const emptyTestimonial = (id: string): Testimonial => ({
  id,
  quote: placeholder(
    "客户评价",
    "经客户同意发布的两三句话评价。",
  ),
  person: placeholder("姓名"),
  role: placeholder("职位与公司"),
});

export const testimonials: readonly Testimonial[] = [
  emptyTestimonial("testimonial-1"),
  emptyTestimonial("testimonial-2"),
];