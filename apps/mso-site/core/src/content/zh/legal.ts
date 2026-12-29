import { placeholder } from "../placeholder";
import type { LegalDocument } from "../types";
import { company } from "./company";

export const privacyPolicy: LegalDocument = {
  title: "隐私政策",
  sections: [
    {
      heading: "责任主体",
      body: [
        placeholder(
          "责任方",
          "注册名称、地址以及隐私相关联系方式。",
        ),
      ],
    },
    {
      heading: "联系表单收集的信息",
      body: [
        "你的姓名、电子邮箱与留言，以及若你选择填写时的公司、感兴趣的服务与预算。",
        "表单还会记录你同意的时间以及当时适用的本政策版本。",
      ],
    },
    {
      heading: "用途",
      body: [
        `${company.name} 使用这些信息回复你的咨询。除非你另行同意，不会用于营销。`,
        placeholder(
          "法律依据",
          "在适用法律下的处理依据。",
        ),
      ],
    },
    {
      heading: "保留期限",
      body: [
        "咨询记录在网站数据库中保留 12 个月后删除。",
      ],
    },
    {
      heading: "其他处理方",
      body: [
        "网站由 Vercel 托管，咨询存储在 Neon 数据库中，邮件由 Resend 发送。",
        placeholder(
          "跨境传输",
          "这些服务商在何处处理数据以及采取的保护措施。",
        ),
      ],
    },
    {
      heading: "垃圾信息防护",
      body: [
        "为限制重复提交，网站会根据你的网络地址与电子邮箱生成单向编码并最多保留两天。你的网络地址不会与咨询记录一并保存。",
      ],
    },
    {
      heading: "分析统计",
      body: [
        "若启用分析功能，网站会先征求同意，仅在你同意后加载。你可随时通过每页底部的链接更改选择。",
      ],
    },
    {
      heading: "你的权利",
      body: [
        placeholder(
          "你的权利",
          "如何申请访问、更正或删除，以及如何投诉。",
        ),
      ],
    },
  ],
};

export const legalNotice: LegalDocument = {
  title: "法律声明",
  sections: [
    {
      heading: "公司信息",
      body: [
        placeholder(
          "公司信息",
          "注册名称、登记号、地址与税号。",
        ),
      ],
    },
    { heading: "联系方式", body: [company.email, company.phone] },
    {
      heading: "内容负责人",
      body: [placeholder("负责人")],
    },
    {
      heading: "使用条款",
      body: [
        placeholder(
          "使用条款",
          "责任、指向其他网站的链接以及对内容享有的权利。",
        ),
      ],
    },
  ],
};