import { placeholder } from "../placeholder";
import type { Company } from "../types";

export const company: Company = {
  name: "Malusi Solutions",
  email: placeholder("电子邮箱"),
  phone: placeholder("电话号码"),
  location: placeholder("所在地"),
  responseTime: placeholder("回复时间"),
};

export const siteDescription =
  "移动应用、网页应用、AI 自动化和定制系统，按你现有的工作方式设计并打造。";
