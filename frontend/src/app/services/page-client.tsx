"use client";

import Link from "next/link";

const services = [
  {
    title: "Website Services",
    desc: "From landing pages to enterprise SaaS — fast, secure, and beautiful websites.",
    href: "/services/website",
  },
  {
    title: "AI Automation",
    desc: "Custom AI agents and workflows that automate your sales, marketing, and operations.",
    href: "/services/ai-automation",
  },
  {
    title: "UI/UX Design",
    desc: "Pixel-perfect, intuitive designs for websites, apps, dashboards, and SaaS products.",
    href: "/services/ui-ux-design",
  },
  {
    title: "3D Design",
    desc: "Photorealistic 3D for architecture, construction, products, animations and more.",
    href: "/services/3d-design",
  },
  {
    title: "College Projects & Reports",
    desc: "IoT, hardware, software & AI college projects with PPT, PDF, DOCX & IEEE-formatted reports.",
    href: "/services/academic-projects",
    cta: "Explore Domains & Formats →",
  },
];

export default function ServicesHomeClient() {
  return (
    <div className="services-overview-page">
      <div className="services-hero">
        <h1 className="services-title svc-fade-up">
          All Our <span className="services-gradient-text">Services</span>
        </h1>
        <p className="services-subtitle svc-fade-up svc-delay-1">
          Five specialized digital &amp; academic services by Skillinf — built for businesses and college students.
        </p>
      </div>
      <div className="services-overview-grid">
        {services.map((service, idx) => (
          <div
            key={service.href}
            className="svc-fade-up"
            style={{ animationDelay: `${idx * 0.1}s` }}
          >
            <Link href={service.href} className="services-overview-card">
              <h2 className="services-overview-card-title">{service.title}</h2>
              <p className="services-overview-card-desc">{service.desc}</p>
              <span className="services-overview-arrow">{service.cta ?? "View Pricing & Details →"}</span>
            </Link>
          </div>
        ))}
      </div>

      {/* SEO: services overview text */}
      <div style={{ padding: '32px 24px 0', maxWidth: '800px', margin: '0 auto' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '12px', color: 'var(--main-text)' }}>
          Digital &amp; Academic Services by Skillinf
        </h2>
        <p style={{ color: 'var(--secondary-text)', lineHeight: 1.75, marginBottom: '12px' }}>
          Skillinf offers five core services across India and globally: website development, AI automation, UI/UX design, 3D design &amp; rendering, and college project development with academic reports &amp; IEEE journal preparation. Our team of developers, designers, embedded engineers, and AI specialists delivers tailored solutions for both businesses and college students.
        </p>
        <p style={{ color: 'var(--secondary-text)', lineHeight: 1.75, marginBottom: '12px' }}>
          For startups, SMEs, and enterprises, we build high-converting landing pages, scalable SaaS platforms, AI-powered automation workflows, Figma design systems, and photorealistic 3D architectural or product renders. For college students, we build working mini and final-year projects across Software, Hardware, IoT, and AI/ML domains.
        </p>
        <p style={{ color: 'var(--secondary-text)', lineHeight: 1.75 }}>
          Every academic project can be paired with complete university documentation in PPT, PDF, and DOCX formats, presentation material for viva evaluations, and double-column IEEE-formatted research papers. Explore any of our five service pages above to review deliverables and get started.
        </p>
      </div>
    </div>
  );
}
