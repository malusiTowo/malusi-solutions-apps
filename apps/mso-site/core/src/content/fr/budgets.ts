import { placeholder } from "../placeholder";
import type { BudgetOption } from "../types";

export const budgetLabels: Readonly<Record<BudgetOption, import("../placeholder").Copy>> = {
  unsure: "Pas encore sûr",
  "range-1": placeholder("Fourchette budgétaire 1"),
  "range-2": placeholder("Fourchette budgétaire 2"),
  "range-3": placeholder("Fourchette budgétaire 3"),
};
