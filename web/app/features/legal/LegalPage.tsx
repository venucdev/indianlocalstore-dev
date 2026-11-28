import { Link } from "react-router";

import { LEGAL_DRAFT_NOTICE, LEGAL_IS_DRAFT, type LegalDocument } from "@ils/shared";

import { PageHeader } from "~/components/ui/PageHeader";

/** A privacy policy or terms page, drawn from the text shared with the phone app. */
export function LegalPage({ document }: { document: LegalDocument }) {
  const other =
    document.slug === "privacy"
      ? { to: "/terms", label: "Terms of use" }
      : { to: "/privacy", label: "Privacy policy" };

  return (
    <div className="page page--medium">
      <title>{document.title} · IndianLocalStore</title>
      <PageHeader title={document.title} subtitle={document.summary} fallbackTo="/account" />

      {LEGAL_IS_DRAFT && (
        <p className="legal__draft" role="note">
          {LEGAL_DRAFT_NOTICE}
        </p>
      )}

      <article className="legal">
        {document.sections.map((section) => (
          <section key={section.heading} className="legal__section">
            <h2 className="legal__heading">{section.heading}</h2>
            {section.paragraphs?.map((text) => (
              <p key={text} className="legal__text">
                {text}
              </p>
            ))}
            {section.items && (
              <ul className="legal__list">
                {section.items.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </article>

      <p className="legal__more">
        Also read our <Link to={other.to}>{other.label}</Link>.
      </p>
    </div>
  );
}
