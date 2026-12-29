import type { ProcessStep } from "../types";

export const processSteps: readonly ProcessStep[] = [
  {
    name: "调研",
    summary: "明确要解决的问题、受影响的人，以及理想结果是什么样子。",
    detail:
      "我们与实际干活的人沟通，查看他们现在用的工具，并写下必须改变的地方。",
    result: "一份简短简报，供你决定接受或拒绝",
  },
  {
    name: "设计",
    summary: "在动手开发之前理清流程与界面。",
    detail:
      "主要任务会变成可点击浏览的界面，让问题在修正成本还低时就暴露出来。",
    result: "主要任务的可点击设计方案",
  },
  {
    name: "开发",
    summary: "分小块开发，方便你打开、试用并反馈。",
    detail: "每一块都有可试用的地方。你的发现会影响接下来要做什么。",
    result: "逐步成型、可用的软件",
  },
  {
    name: "上线",
    summary: "测试、迁移数据并发布。",
    detail:
      "迁移并校验现有数据，培训将要运营系统的人，并为发布准备回退方案。",
    result: "成品系统正式上线",
  },
  {
    name: "支持",
    summary: "在人们开始依赖之后，修复、调整并扩展。",
    detail:
      "真实使用总会带来新认识。变更按同样方式协商、验证并发布。",
    result: "能跟上工作节奏的系统",
  },
];