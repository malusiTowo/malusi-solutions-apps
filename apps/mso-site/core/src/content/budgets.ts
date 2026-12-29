import { type Copy, placeholder } from "./placeholder";

export const BudgetOptions = ["unsure", "range-1", "range-2", "range-3"] as const;
export type BudgetOption = (typeof BudgetOptions)[number];

export const budgetLabels: Readonly<Record<BudgetOption, Copy>> = {
  unsure: "Not sure yet",
  "range-1": placeholder("Budget range 1"),
  "range-2": placeholder("Budget range 2"),
  "range-3": placeholder("Budget range 3"),
};
