import { ArrowUpRight, Mail, MessagesSquare } from "lucide-react";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { supportChatPath } from "@/components/redesign/navigation";
import { companyProfile } from "@/lib/company-profile";
import type { Locale } from "@/lib/dictionaries";
import { buildPageMetadata } from "@/lib/seo";
import styles from "./contact.module.css";

export function contactMetadata(locale: Locale) {
  const en = locale === "en";
  return buildPageMetadata({
    title: en ? "Contact Us | ENHE AI" : "联系我们 | ENHE AI",
    description: en
      ? "Contact ENHE AI for help with products, memberships or downloads, share feedback, or discuss business partnerships."
      : "联系 ENHE AI 获取产品使用、会员与下载帮助，提交投诉与建议，或洽谈商业合作。",
    path: "/contact", localeKey: locale, locale: en ? "en_US" : "zh_CN",
  });
}

export function ContactPageShell({ locale }: { locale: Locale }) {
  const en = locale === "en";
  const email = <a href={companyProfile.email.href}><Mail aria-hidden size={17} />{companyProfile.email.value}</a>;
  return (
    <PublicSiteChrome forceLocale={locale}>
      <main className={styles.contact}>
        <h1>{en ? "Contact Us" : "联系我们"}</h1>
        <section>
          <h2>{en ? "ENHE AI Customer Support" : "ENHE AI 客户支持"}</h2>
          <div className={styles.box}>
            <p>{en
              ? "For help with a product, membership, or download, join the support chat. Please send order details by email only."
              : "产品使用、会员或下载遇到问题，可以进入在线支持群。涉及订单或账号信息，请通过邮件联系我们。"}</p>
            <div className={styles.channels}>
              <a href={supportChatPath}><MessagesSquare aria-hidden size={17} />{en ? "24/7 Online Support" : "24/7在线支持"}</a>
              {email}
            </div>
          </div>
        </section>
        <section>
          <h2>{en ? "Complaints & Feedback" : "投诉与建议"}</h2>
          <div className={styles.box}>{email}</div>
        </section>
        <section>
          <h2>{en ? "Partnerships" : "合作发展"}</h2>
          <div className={styles.box}>
            <div className={styles.row}><span>{en ? "Business inquiries" : "商业合作"}</span>{email}</div>
          </div>
        </section>
        <section>
          <h2>{en ? "ENHE AI Social Media" : "ENHE AI 社交媒体"}</h2>
          <div className={styles.box}>
            <div className={styles.row}><span>X</span>
              <a href="https://x.com/Amenenhe_ai" target="_blank" rel="noreferrer">@Amenenhe_ai<ArrowUpRight aria-hidden size={16} /></a>
            </div>
            <div className={styles.row}><span>YouTube</span>
              <a href="https://www.youtube.com/@ENHEAI-AIBuilder" target="_blank" rel="noreferrer">@ENHEAI-AIBuilder<ArrowUpRight aria-hidden size={16} /></a>
            </div>
            <div className={styles.row}><span>{en ? "Xiaohongshu ID" : "小红书号"}</span><bdi>27720250582</bdi></div>
          </div>
        </section>
      </main>
    </PublicSiteChrome>
  );
}
