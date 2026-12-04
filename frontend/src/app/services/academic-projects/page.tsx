import type { Metadata } from "next";
import PageClient from "./page-client";

export const dynamic = 'force-static';

const BASE_URL = "https://www.skillinf.in";

export const metadata: Metadata = {
  title: "College Projects & Academic Reports (IoT, Software, IEEE) | Skillinf",
  description:
    "End-to-end college project development (Software, Hardware, IoT, AI/ML) and academic documentation (PPT, PDF, DOCX reports, presentation material, and IEEE-formatted journals).",
  keywords: [
    "college student project making India",
    "final year IoT projects",
    "software engineering final year project",
    "hardware embedded systems project",
    "AI ML college projects",
    "IEEE format journal preparation",
    "college project report DOCX PDF",
    "project viva PPT presentation",
    "mini and major college projects",
    "Skillinf academic services",
  ],
  alternates: {
    canonical: `${BASE_URL}/services/academic-projects`,
  },
  openGraph: {
    title: "College Projects & Academic Reports — IoT, Software & IEEE | Skillinf",
    description:
      "Custom college mini & final-year projects across Software, Hardware, IoT, and AI/ML, plus PPT, PDF, DOCX reports, presentation material, and IEEE-formatted journal preparation.",
    url: `${BASE_URL}/services/academic-projects`,
    type: "website",
    locale: "en_IN",
    siteName: "Skillinf",
  },
  twitter: {
    card: "summary_large_image",
    title: "College Projects & Academic Reports — IoT, Software & IEEE | Skillinf",
    description:
      "IoT, Hardware, Software & AI college projects with PPT, PDF, DOCX reports and IEEE-formatted journal preparation.",
  },
};

const serviceSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "College Projects & Academic Reports",
  provider: {
    "@type": "Organization",
    name: "Skillinf",
    url: BASE_URL,
    telephone: "+919489922054",
  },
  serviceType: "Academic Project Development & Technical Documentation",
  description:
    "End-to-end mini and final-year college project building across Software, Hardware, IoT, and AI/ML domains, along with PPT, PDF, DOCX reports, presentation material, and IEEE-formatted research journal preparation.",
  url: `${BASE_URL}/services/academic-projects`,
  areaServed: {
    "@type": "Country",
    name: "India",
  },
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Project Domains & Report Formats",
    itemListElement: [
      {
        "@type": "Offer",
        name: "Software & Full Stack Projects",
        description: "Web, mobile, cloud, SaaS, and database-driven college projects with full source code and walkthrough.",
      },
      {
        "@type": "Offer",
        name: "IoT & Smart Systems Projects",
        description: "ESP32, Arduino, Raspberry Pi, sensor-cloud integrations, MQTT/Firebase telemetry, and live dashboards.",
      },
      {
        "@type": "Offer",
        name: "Hardware & Embedded Projects",
        description: "Embedded firmware, PCB/circuit integration, robotics, and working hardware demo guidance.",
      },
      {
        "@type": "Offer",
        name: "AI, ML & Data Science Projects",
        description: "Computer vision, NLP, predictive models, Python notebooks, and evaluation metrics.",
      },
      {
        "@type": "Offer",
        name: "PPT, PDF, DOCX & IEEE Journal Preparation",
        description: "University-formatted project reports, viva presentation decks, and double-column IEEE research papers.",
      },
    ],
  },
};

const breadcrumbSchema = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: BASE_URL },
    { "@type": "ListItem", position: 2, name: "Services", item: `${BASE_URL}/services` },
    { "@type": "ListItem", position: 3, name: "College Projects & Reports", item: `${BASE_URL}/services/academic-projects` },
  ],
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <PageClient />
    </>
  );
}
