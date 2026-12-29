import { placeholder } from "../placeholder";
import type { Faq } from "../types";

export const faqs: readonly Faq[] = [
  {
    id: "cost",
    question: "项目费用是多少？",
    answer: [
      "每个项目都会在首次沟通、范围明确后再报价。价格取决于界面与用户类型数量、所需集成，以及是否需要迁移现有数据。",
      placeholder(
        "定价方式",
        "首次沟通之后如何定价。",
      ),
    ],
  },
  {
    id: "time",
    question: "需要多长时间？",
    answer: [
      "取决于项目范围。调研阶段结束后你会拿到带里程碑的计划，并可以沿途试用已可用的部分。",
      placeholder(
        "常见周期",
        "更细致地说明哪些因素决定工期。",
      ),
    ],
  },
  {
    id: "existing",
    question: "能否与我们现有的系统配合？",
    answer: [
      "可以，在合理的情况下。调研阶段会评估现有工具与数据，新软件会连接你希望保留的部分。",
    ],
  },
  {
    id: "ownership",
    question: "完成后代码归谁？",
    answer: [
      placeholder(
        "所有权与许可",
        "所有权、许可以及对账号与商店的访问。",
      ),
    ],
  },
  {
    id: "after",
    question: "上线之后会怎样？",
    answer: [
      placeholder(
        "上线后支持",
        "上线后提供的支持内容。",
      ),
    ],
  },
  {
    id: "start",
    question: "开始之前需要我们先提供什么？",
    answer: [
      "对问题的简短描述、目前实际干活的人，以及能拍板的人。只有一个粗略想法也可以从这里开始。",
    ],
  },
];