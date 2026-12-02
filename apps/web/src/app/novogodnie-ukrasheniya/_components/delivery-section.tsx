import { TruckIcon } from "lucide-react";
import Link from "next/link";

const DELIVERY_STEPS = [
  [
    "Выберите набор или свой состав",
    "Начните с готового набора — от небольшой семёрки до «Сказочного терема» на 14 фигурок — или соберите свой состав поштучно. Подарочный футляр-шкатулка с ложементом добавляется одним нажатием.",
  ],
  [
    "Оформите заказ онлайн",
    "На следующем шаге выберите удобный пункт выдачи Ozon — стоимость и точная дата доставки рассчитываются сразу до оплаты.",
  ],
  [
    "Заберите и украсьте ёлку",
    "Изготовим ваш заказ за 2–4 дня и бережно отправим через Ozon Доставку. Уведомление о прибытии придёт в приложение Ozon.",
  ],
] as const;

export function DeliverySection() {
  return (
    <section
      id="delivery"
      className="ny-section"
      aria-labelledby="delivery-title"
    >
      <p className="ny-eyebrow">От нашей мастерской — к вашему празднику</p>
      <h2 id="delivery-title" className="ny-heading">
        Как получить украшения
      </h2>
      <div className="mt-8 rounded-3xl border border-(--ny-accent)/15 bg-(--ny-paper) p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-(--ny-accent) text-white">
              <TruckIcon className="size-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-taupe">
                Ozon Доставка
              </p>
              <p className="mt-2 max-w-xl font-serif text-2xl leading-tight text-espresso sm:text-3xl">
                До пункта выдачи — обычно около 150 ₽
              </p>
            </div>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-taupe sm:text-right">
            Точную стоимость и дату покажем сразу при выборе пункта — до оплаты
            заказа.
          </p>
        </div>
      </div>
      <ol className="mt-10 grid gap-8 md:grid-cols-3">
        {DELIVERY_STEPS.map(([title, text], index) => (
          <li key={title}>
            <p className="ny-eyebrow" aria-hidden="true">
              0{index + 1}
            </p>
            <h3 className="font-serif text-2xl">{title}</h3>
            <p className="mt-3 text-sm leading-relaxed text-taupe">{text}</p>
          </li>
        ))}
      </ol>
      <Link
        href="/offer"
        className="mt-8 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        Условия заказа и возврата
      </Link>
    </section>
  );
}
