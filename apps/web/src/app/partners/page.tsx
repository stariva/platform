import type { Metadata } from "next";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { SITE_URL as BASE_URL, SITE_OPEN_GRAPH } from "@/lib/site-url";
import { PartnersFaq } from "./_components/partners-faq";
import { PartnersHero } from "./_components/partners-hero";
import { PartnersProcess } from "./_components/partners-process";
import { faq, PARTNER_TERMS } from "./_data";

export const metadata: Metadata = {
  title: `Партнёрам: скидка ${PARTNER_TERMS.clientDiscount} вашим клиенткам`,
  description: `Рекомендуйте изделия макраме ручной работы Stariva: клиентка, которая назовёт ваше имя, получит скидку ${PARTNER_TERMS.clientDiscount} на первый заказ. Без анкет и договоров.`,
  alternates: {
    canonical: `${BASE_URL}/partners`,
    types: {
      "text/markdown": [
        {
          url: `${BASE_URL}/partners/index.md`,
          title: "Партнёрам Stariva — Markdown-версия",
        },
      ],
    },
  },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    type: "website",
    title: "Партнёрам — Stariva",
    description: `Посоветуйте Stariva — клиентка получит скидку ${PARTNER_TERMS.clientDiscount}.`,
    url: `${BASE_URL}/partners`,
    images: [
      {
        url: "/images/photoshoots/wedding-sea.png",
        alt: "Свадебная арка с макраме на пляже — Stariva",
      },
    ],
  },
};

export default function PartnersPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Партнёрам", href: "/partners" },
        ]}
      />
      <FAQJsonLd
        items={faq.map((item) => ({ question: item.q, answer: item.a }))}
      />

      <Header variant="transparent" />

      <main id="main-content" tabIndex={-1}>
        <PartnersHero />
        <PartnersProcess />
        <PartnersFaq />
      </main>

      <Footer />
    </>
  );
}
