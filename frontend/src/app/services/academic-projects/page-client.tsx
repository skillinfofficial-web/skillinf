"use client";

import { GraduationCap } from "lucide-react";

const WA_ICON = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
    <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.123 1.532 5.856L.057 23.999l6.305-1.654A11.947 11.947 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.793 9.793 0 01-5.015-1.381l-.36-.214-3.733.979 1.001-3.64-.234-.374A9.818 9.818 0 012.182 12C2.182 6.573 6.573 2.182 12 2.182S21.818 6.573 21.818 12 17.427 21.818 12 21.818z"/>
  </svg>
);

const capabilities = [
  "Mini & Final Year Projects",
  "IoT Sensor & Cloud Systems",
  "Hardware & Embedded Prototypes",
  "Full Stack Web & Mobile Apps",
  "AI / ML & Computer Vision",
  "Arduino, ESP32 & Raspberry Pi",
  "MQTT & Firebase Telemetry",
  "IEEE Double-Column Papers",
  "University Project Reports",
  "Editable DOCX Documentation",
  "Print-Ready PDF Formatting",
  "Viva & Review PPT Decks",
  "Presentation Material & Notes",
  "Literature Survey (10-15 Papers)",
  "UML, DFD & ER Diagrams",
  "Block & Circuit Diagrams",
  "Sequential IEEE Citations",
  "Code Walkthrough & Viva Prep",
];

interface CategoryCard {
  name: string;
  badge?: string;
  scope: string;
  deliverable: string;
  support: string;
  features: string[];
  popular?: boolean;
}

const projectDomains: CategoryCard[] = [
  {
    name: "Software & Full Stack",
    badge: "Software Domain",
    scope: "Mini & Major Projects",
    deliverable: "Source Code + Setup",
    support: "Live Demo & Viva Prep",
    features: [
      "Web apps (React, Next.js, Node, Django)",
      "Mobile apps (Flutter, React Native)",
      "REST APIs & Database Schema Design",
      "Authentication & Admin Dashboards",
      "GitHub repo & deployment walkthrough",
    ],
  },
  {
    name: "IoT & Smart Systems",
    badge: "Most Requested",
    popular: true,
    scope: "Mini & Major Projects",
    deliverable: "Firmware + Cloud UI",
    support: "Hardware & Viva Prep",
    features: [
      "ESP32, ESP8266, Arduino & Raspberry Pi",
      "Sensor & actuator interfacing (DHT, MQ, PIR)",
      "MQTT, Firebase & ThingSpeak telemetry",
      "Live web/mobile monitoring dashboard",
      "Circuit schematic & wiring guide",
    ],
  },
  {
    name: "Hardware & Embedded",
    badge: "Hardware Domain",
    scope: "Prototype & Major",
    deliverable: "Circuit + Firmware",
    support: "Testing & Demo Prep",
    features: [
      "Embedded C/C++ & MicroPython code",
      "Robotics, smart automation & power modules",
      "Sensor calibration & PCB layout guidance",
      "Hardware block & pinout diagrams",
      "Recorded demo backup for viva",
    ],
  },
  {
    name: "AI, ML & Data Science",
    badge: "AI & ML Domain",
    scope: "Research & Major",
    deliverable: "Model + Notebook/UI",
    support: "Metrics & Viva Prep",
    features: [
      "Computer Vision (OpenCV, YOLO)",
      "NLP, RAG chatbots & LLM workflows",
      "Prediction & classification pipelines",
      "Accuracy, F1 & confusion matrix plots",
      "Interactive Flask / Streamlit frontend",
    ],
  },
];

const reportFormats: CategoryCard[] = [
  {
    name: "PPT & Presentation Material",
    badge: "PPT / PPTX",
    scope: "Review 1, 2 & Final Viva",
    deliverable: "Editable .pptx + PDF",
    support: "Viva Q&A Notes",
    features: [
      "10-15 crisp university review slides",
      "Problem statement & gap analysis",
      "System architecture & tech stack visuals",
      "Result screenshots & metric charts",
      "Speaker notes & common viva Q&A",
    ],
  },
  {
    name: "Word Project Report",
    badge: "DOCX Format",
    scope: "Complete Thesis / Report",
    deliverable: "Editable .docx File",
    support: "University Layout Match",
    features: [
      "Title page, certificate & abstract",
      "All chapters (Intro to Future Scope)",
      "UML, DFD, ER & block diagrams",
      "Code snippets & testing tables",
      "Auto-updated TOC, List of Figures & Tables",
    ],
  },
  {
    name: "Print-Ready Final Report",
    badge: "PDF Format",
    scope: "Submission & Binding",
    deliverable: "Print-Ready .pdf",
    support: "Margin & Page Check",
    features: [
      "Clean typography, headers & page numbers",
      "High-resolution diagrams & screenshots",
      "Consistent chapter & figure numbering",
      "Verified margins for spiral/hard binding",
      "Zero formatting shift across devices",
    ],
  },
  {
    name: "IEEE Journal Preparation",
    badge: "IEEE Standard",
    popular: true,
    scope: "Conference & Journal",
    deliverable: "IEEE DOCX / LaTeX + PDF",
    support: "Citation & Layout Check",
    features: [
      "Official double-column IEEE format",
      "150-250 word Abstract & Index Terms",
      "Roman-numeral sections & subheadings",
      "Properly captioned figures, tables & equations",
      "Sequential [1] IEEE references & citations",
    ],
  },
];

const WA_NUMBER = "919489922054";

function buildWaUrl(categoryGroup: string, itemName: string) {
  const message = encodeURIComponent(
    `Hi Skillinf Team! \uD83D\uDC4B\n\n` +
    `I'm interested in your *College Projects & Academic Reports* service.\n` +
    `*Category:* ${categoryGroup}\n` +
    `*Selected Option:* ${itemName}\n\n` +
    `Could you please share more details and guide me on getting started?\n` +
    `Looking forward to hearing from you!`
  );
  return `https://wa.me/${WA_NUMBER}?text=${message}`;
}

export default function AcademicProjectsClient() {
  return (
    <div className="services-page-container">
      <div className="services-hero">
        <h1 className="services-title svc-fade-up">
          College <span className="services-gradient-text">Projects &amp; Reports</span>
        </h1>
        <p className="services-subtitle svc-fade-up svc-delay-1">
          Complete college mini &amp; final-year project development across Software, Hardware, IoT, and AI/ML — paired with university-ready PPT, PDF, DOCX reports, presentation material, and IEEE-formatted journals.
        </p>
      </div>

      {/* Capabilities Grid */}
      <div className="services-section">
        <h2 className="services-section-title">What We Build &amp; Prepare</h2>
        <div className="services-grid">
          {capabilities.map((item, idx) => (
            <div
              key={idx}
              className="service-chip service-chip--accent svc-fade-in"
              style={{ animationDelay: `${idx * 0.02}s` }}
            >
              <GraduationCap size={14} className="service-chip-icon accent" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Project Domains */}
      <div className="services-pricing">
        <h2 className="services-pricing-title">Project Making by Domain</h2>
        <p className="services-pricing-subtitle">
          Choose your engineering or degree project domain — built with clean code, working demos, and viva guidance.
        </p>
        <div className="pricing-grid">
          {projectDomains.map((domain, idx) => (
            <div
              key={domain.name}
              className={`pricing-card svc-fade-up${domain.popular ? " pricing-card--popular pricing-card--accent-pop" : ""}`}
              style={{ animationDelay: `${idx * 0.08}s` }}
            >
              {domain.badge && (
                <div className="pricing-badge pricing-badge--accent">{domain.badge}</div>
              )}
              <h3 className="pricing-plan-name" style={{ marginBottom: 16 }}>{domain.name}</h3>
              <div className="pricing-meta">
                <div className="pricing-meta-row"><span>Scope</span><span>{domain.scope}</span></div>
                <div className="pricing-meta-row"><span>Deliverables</span><span>{domain.deliverable}</span></div>
                <div className="pricing-meta-row pricing-meta-divider"><span>Guidance</span><span>{domain.support}</span></div>
                <ul className="pricing-features">
                  {domain.features.map((f, fi) => (
                    <li key={fi}><span className="pricing-dot" />{f}</li>
                  ))}
                </ul>
              </div>
              <a
                href={buildWaUrl("Project Making", domain.name)}
                target="_blank"
                rel="noopener noreferrer"
                className="pricing-cta"
              >
                <WA_ICON />
                Discuss {domain.name.split(" ")[0]} Project
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* Reports & Journals by Format */}
      <div className="services-pricing" style={{ marginTop: 64 }}>
        <h2 className="services-pricing-title">Reports, Presentations &amp; Journals by Format</h2>
        <p className="services-pricing-subtitle">
          Structured academic documentation formatted cleanly for reviews, final submissions, and IEEE publications.
        </p>
        <div className="pricing-grid">
          {reportFormats.map((format, idx) => (
            <div
              key={format.name}
              className={`pricing-card svc-fade-up${format.popular ? " pricing-card--popular pricing-card--accent-pop" : ""}`}
              style={{ animationDelay: `${idx * 0.08}s` }}
            >
              {format.badge && (
                <div className="pricing-badge pricing-badge--accent">{format.badge}</div>
              )}
              <h3 className="pricing-plan-name" style={{ marginBottom: 16 }}>{format.name}</h3>
              <div className="pricing-meta">
                <div className="pricing-meta-row"><span>Use Case</span><span>{format.scope}</span></div>
                <div className="pricing-meta-row"><span>Output</span><span>{format.deliverable}</span></div>
                <div className="pricing-meta-row pricing-meta-divider"><span>Quality</span><span>{format.support}</span></div>
                <ul className="pricing-features">
                  {format.features.map((f, fi) => (
                    <li key={fi}><span className="pricing-dot" />{f}</li>
                  ))}
                </ul>
              </div>
              <a
                href={buildWaUrl("Reports & Journals", format.name)}
                target="_blank"
                rel="noopener noreferrer"
                className="pricing-cta"
              >
                <WA_ICON />
                Request {format.badge || format.name}
              </a>
            </div>
          ))}
        </div>

        <div className="pricing-disclaimer pricing-disclaimer--accent svc-fade-up">
          <span className="pricing-disclaimer-label pricing-disclaimer-label--accent">Note:</span>
          Every project and report is customized to your college guidelines, topic, and department format. Contact Skillinf on WhatsApp to share your syllabus or abstract.
        </div>
      </div>

      {/* SEO & Process Description */}
      <div style={{ padding: '32px 24px 0' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '12px', color: 'var(--main-text)' }}>
          End-to-End College Project &amp; IEEE Documentation Support
        </h2>
        <p style={{ color: 'var(--secondary-text)', lineHeight: 1.75, marginBottom: '12px' }}>
          Skillinf helps B.E., B.Tech, MCA, BCA, M.Sc, and diploma students turn their academic project ideas into working software applications, IoT smart systems, embedded hardware prototypes, and AI/ML models. Whether you need a mini project or a full final-year capstone, we provide clean source code, architecture walkthroughs, and viva preparation so you can present with confidence.
        </p>
        <p style={{ color: 'var(--secondary-text)', lineHeight: 1.75, marginBottom: '12px' }}>
          For hardware and IoT projects, our deliverables cover microcontroller firmware (ESP32, ESP8266, Arduino, Raspberry Pi), sensor and actuator integration, MQTT/Firebase/ThingSpeak cloud connectivity, and live monitoring dashboards — along with circuit schematics and demo backups for review day.
        </p>
        <p style={{ color: 'var(--secondary-text)', lineHeight: 1.75 }}>
          Alongside project implementation, we prepare complete academic documentation in every required format: editable DOCX reports structured around standard university chapters (Introduction, Literature Survey, System Architecture with UML/DFD/ER diagrams, Implementation, Results &amp; Testing, Conclusion), print-ready PDFs, crisp PowerPoint (PPT) review &amp; viva slides, and double-column IEEE-formatted conference or journal papers with proper abstract, index terms, and sequential citations.
        </p>
      </div>
    </div>
  );
}
