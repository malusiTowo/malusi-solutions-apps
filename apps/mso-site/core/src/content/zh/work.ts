import type { Project } from "../types";

export const projects: readonly Project[] = [
  {
    id: "eiwie",
    service: "bespoke-systems",
    name: "Eiwie：面向餐厅与酒吧的一站式平台",
    client: "创始人经历：Eiwie 首席技术官",
    brief:
      "面向餐厅与酒吧的多平台应用，覆盖 iOS、Android 与网页。将预订、外带与外卖订单、客户管理、评价与收银合于一体。",
  },
  {
    id: "kb-corp",
    service: "mobile-apps",
    name: "Kb corp 的餐厅应用与网站",
    client: "创始人经历：Kb corp 全栈开发工程师",
    brief:
      "为餐饮行业打造的两款 React Native 应用与两个 React.js 网站，后端采用 Meteor.js 与 GraphQL，数据库为 MongoDB。",
  },
  {
    id: "favourup",
    service: "web-apps",
    name: "Favourup 网站与 WordPress 插件",
    client: "创始人经历：Favourup（伦敦）全栈网页开发工程师",
    brief:
      "为一家时尚与化妆品公司改进其 Laravel 与 Vue.js 网站，并开发 WordPress 插件，用于展示客户在网站上制作的产品。",
  },
];
