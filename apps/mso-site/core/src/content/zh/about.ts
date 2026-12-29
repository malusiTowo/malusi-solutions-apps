import { placeholder } from "../placeholder";
import type { About } from "../types";

export const about: About = {
  story: [
    "Malusi Solutions 为已超出起步工具能力的企业打造移动应用、网页应用、AI 自动化和定制系统。",
    placeholder(
      "服务对象",
      "公司服务的客户类型，以及接受与不接受的项目范围。",
    ),
  ],
  founder: {
    name: "Malusi Towo",
    role: "创始人",
    bio: "Malusi 是软件工程师兼设计师，自 Epitech 求学期间起便从事移动与网页产品开发。他担任 Eiwie 的 CTO，领导面向餐厅与酒吧的平台技术，并于 2025 年创立 Malusi Solutions，为其他企业打造软件。他使用英语和法语工作。",
  },
  facts: [
    { label: "所在地", value: placeholder("所在地") },
    { label: "服务领域", value: placeholder("市场与行业") },
    { label: "语言", value: "英语、法语" },
  ],
};