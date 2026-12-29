import { placeholder } from "../placeholder";
import type { BudgetOption } from "../types";

export const budgetLabels: Readonly<Record<BudgetOption, import("../placeholder").Copy>> = {
  unsure: "Not sure yet",
  "range-1": placeholder("Budget range 1"),
  "range-2": placeholder("Budget range 2"),
  "range-3": placeholder("Budget range 3"),
};
