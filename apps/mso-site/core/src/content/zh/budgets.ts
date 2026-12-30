import { placeholder } from "../placeholder";
import type { BudgetOption } from "../types";

export const budgetLabels: Readonly<Record<BudgetOption, import("../placeholder").Copy>> = {
  unsure: "还不确定",
  "range-1": placeholder("预算区间 1"),
  "range-2": placeholder("预算区间 2"),
  "range-3": placeholder("预算区间 3"),
};
