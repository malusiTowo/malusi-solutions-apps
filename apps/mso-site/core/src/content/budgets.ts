import type { BudgetOption } from "../contact/fields";
import { type Copy, placeholder } from "./placeholder";

export const budgetLabels: Readonly<Record<BudgetOption, Copy>> = {
  unsure: "Not sure yet",
  "range-1": placeholder("Budget range 1"),
  "range-2": placeholder("Budget range 2"),
  "range-3": placeholder("Budget range 3"),
};
