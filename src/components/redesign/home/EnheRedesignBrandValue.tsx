import { HOME_COPY } from "@/lib/redesign/home/home-copy";
import type { RedesignLocale } from "@/components/redesign/types";

export function EnheRedesignBrandValue({ locale, showBrandDefinition }: { locale: RedesignLocale; showBrandDefinition?: boolean }) {
  const copy = HOME_COPY[locale];

  return (
    <section
      className="redesign-home redesign-home-brand-value"
      data-locale={locale}
      aria-labelledby={`redesign-home-brand-value-title-${locale}`}
    >
      <div className="redesign-home-brand-value-inner">
        <h2 id={`redesign-home-brand-value-title-${locale}`} className="redesign-bold-copy">{copy.value.heading}</h2>
        {showBrandDefinition && copy.brandDefinition && <p className="redesign-brand-definition">{copy.brandDefinition}</p>}
      </div>
    </section>
  );
}
