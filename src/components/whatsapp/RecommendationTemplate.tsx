import logoMewsOne from "../../../assets/images/mews-one-logo.png";
import {
  NEXT_STEPS,
  type RecommendationPage,
} from "@/lib/whatsappDelivery";

const INTRO =
  "These are the investment options discussed on your call with Joseph Mews. This is not a rental. A price or yield appears only when your consultant included a fact they checked.";

export function RecommendationTemplate({ page }: { page: RecommendationPage }) {
  const next = NEXT_STEPS.find((step) => step.id === page.nextStep);
  const prepared = page.preparedBy.trim() || "the Joseph Mews team";

  return (
    <article className="jm-share">
      <header className="mx-auto flex w-full max-w-xl flex-col gap-8 px-5 py-10 sm:px-8 sm:py-14">
        <img
          src={logoMewsOne}
          alt="Mews One — by Joseph Mews Property"
          className="h-16 w-auto max-w-[14rem] object-contain object-left"
        />
        <div className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1D1D1F]/70">
            Prepared for
          </p>
          <h1 className="font-serif text-4xl leading-none tracking-tight sm:text-5xl">
            {page.name}
          </h1>
          <p className="max-w-prose text-base leading-relaxed">{INTRO}</p>
        </div>
      </header>
      <div className="mx-auto w-full max-w-xl space-y-4 px-5 sm:px-8">
        {page.properties.map((property, index) => (
          <section
            key={`${page.id}-${index}`}
            className="rounded-2xl bg-white px-5 py-5"
          >
            <h2 className="font-serif text-2xl leading-tight">{property.name}</h2>
            {property.area ? (
              <p className="mt-1 text-sm text-[#1D1D1F]/70">{property.area}</p>
            ) : null}
            <p className="mt-3 text-base leading-relaxed">{property.why}</p>
            {property.checkedFact ? (
              <p className="mt-4 border-t border-[#1D1D1F]/10 pt-3 text-sm">
                <span className="font-bold">Checked fact. </span>
                {property.checkedFact}
              </p>
            ) : null}
          </section>
        ))}
        <section className="rounded-2xl bg-[#FCC11D] px-5 py-5 text-[#1D1D1F]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em]">Next step</p>
          <h2 className="mt-2 font-serif text-2xl leading-tight">
            {next?.label ?? "Talk to your consultant"}
          </h2>
          {page.nextDetail ? (
            <p className="mt-2 text-base leading-relaxed">{page.nextDetail}</p>
          ) : null}
        </section>
      </div>
      <footer className="mx-auto w-full max-w-xl px-5 py-10 text-sm leading-relaxed text-[#1D1D1F]/70 sm:px-8">
        Prepared by {prepared}. Joseph Mews sells investment property. This page
        is a note from your call, not an offer and not a valuation.
      </footer>
    </article>
  );
}
