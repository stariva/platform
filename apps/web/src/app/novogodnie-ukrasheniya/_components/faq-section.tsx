import { NEW_YEAR_FAQ } from "@/lib/catalog/product-faq";

export function FaqSection() {
  return (
    <section id="faq" className="ny-section" aria-labelledby="faq-title">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="ny-eyebrow">Частые вопросы</p>
          <h2 id="faq-title" className="ny-heading">
            Что спрашивают о коллекции
          </h2>
        </div>
      </div>
      <div className="mt-10 grid gap-3 lg:grid-cols-2">
        {NEW_YEAR_FAQ.map((item) => (
          <details
            key={item.question}
            className="group self-start overflow-hidden rounded-2xl border border-espresso/10 bg-(--ny-paper)"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-espresso transition-colors hover:bg-white/60">
              <span className="text-sm font-medium leading-snug">
                {item.question}
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                className="shrink-0 transition-transform duration-200 group-open:rotate-180"
              >
                <path
                  d="M3 6l5 5 5-5"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </summary>
            <p className="border-t border-espresso/8 px-5 pb-4 pt-3 text-sm leading-relaxed text-taupe">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
