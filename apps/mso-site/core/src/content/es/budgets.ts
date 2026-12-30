import { placeholder } from "../placeholder";
import type { BudgetOption } from "../types";

export const budgetLabels: Readonly<Record<BudgetOption, import("../placeholder").Copy>> = {
  unsure: "Aún no lo sé",
  "range-1": placeholder("Rango de presupuesto 1"),
  "range-2": placeholder("Rango de presupuesto 2"),
  "range-3": placeholder("Rango de presupuesto 3"),
};
