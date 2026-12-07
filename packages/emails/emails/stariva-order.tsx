import { Column, Img, Row, Section, Text } from "@react-email/components";
import { colors, fonts, labelCaps, StarivaLayout } from "./stariva-layout";

/**
 * Статусы заказа на товары, о которых покупатель узнаёт письмом. Остальные
 * (ожидание оплаты сразу после оформления, сборка в Ozon, возврат заявки на
 * согласование) либо видны покупателю на экране, либо служебные.
 */
export const ORDER_EMAIL_STATUSES = [
  "requested",
  "awaiting_deposit",
  "in_production",
  "awaiting_balance",
  "paid",
  "ready_to_ship",
  "shipped",
  "ready_for_pickup",
  "delivered",
  "declined",
  "canceled",
  "refunded",
] as const;

export type OrderEmailStatus = (typeof ORDER_EMAIL_STATUSES)[number];

export function isOrderEmailStatus(status: string): status is OrderEmailStatus {
  return (ORDER_EMAIL_STATUSES as readonly string[]).includes(status);
}

export interface OrderEmailItem {
  name: string;
  quantity: number;
  /** Обложка товара (абсолютный URL); null — товара уже нет в каталоге. */
  image: string | null;
}

/** Сторона квадратной миниатюры товара в письме, px. */
const THUMB = 72;

export interface StarivaOrderEmailProps {
  status: OrderEmailStatus;
  orderNumber: number;
  /** Страница заказа: покупатель подтверждает её телефоном из заказа. */
  orderUrl: string;
  items: OrderEmailItem[];
  /** Суммы в копейках. */
  amountTotal: number;
  amountDelivery: number;
  depositAmount: number | null;
  /** Срок изготовления, который назвал мастер. */
  leadTime: string | null;
  /** «16 октября» — до какого дня ждём текущую оплату. */
  paymentDueLabel: string | null;
  trackingNumber: string | null;
  declineReason: string | null;
  /** Доплата без доставки: пункт выберет покупатель, и сайт посчитает доставку. */
  deliveryQuoteNeeded?: boolean;
  /** Отправление оформлено в Ozon: штрихкод для получения — в приложении Ozon. */
  ozonDelivery?: boolean;
}

const rubles = (kopecks: number) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(kopecks / 100);

function balanceOf(props: StarivaOrderEmailProps) {
  return props.amountTotal - (props.depositAmount ?? 0);
}

function copy(props: StarivaOrderEmailProps) {
  const no = `№${props.orderNumber}`;
  const fullPrepayment =
    props.depositAmount !== null &&
    props.depositAmount > 0 &&
    props.depositAmount === props.amountTotal;
  const due = props.paymentDueLabel ? ` до ${props.paymentDueLabel}` : "";
  switch (props.status) {
    case "requested":
      return {
        subject: `Заявка ${no} принята`,
        heading: "Заявка принята",
        intro:
          "Спасибо! Оплачивать пока ничего не нужно: мастер свяжется с вами, чтобы обсудить мерки, цвет и цену. Мерки и пожелания можно сразу указать на странице заказа.",
        button: "Открыть заказ",
      };
    case "awaiting_deposit":
      if (fullPrepayment) {
        return {
          subject: `Заказ ${no} ждёт оплаты`,
          heading: "Заказ ждёт оплаты",
          intro: `Заказ оформлен. Оплатите ${rubles(props.amountTotal)}${due} — после оплаты мастер начнёт изготовление. Доставка уже входит в сумму, доплата не понадобится.`,
          button: "Оплатить заказ",
        };
      }
      return {
        subject: `Заказ ${no} согласован: внесите предоплату`,
        heading: "Заказ согласован",
        intro: `Мастер согласовал ваш заказ. Внесите предоплату ${rubles(props.depositAmount ?? 0)}${due} — и мастер начнёт плести. Пункт выдачи Ozon и доставку выберете позже, когда изделие будет готово.`,
        button: "Внести предоплату",
      };
    case "in_production":
      if (fullPrepayment) {
        return {
          subject: `Заказ ${no} оплачен полностью`,
          heading: "Спасибо, заказ оплачен",
          intro: `Оплата ${rubles(props.amountTotal)} получена. Мастер изготовит ваши изделия${props.leadTime ? `, срок изготовления — ${props.leadTime}` : ""}. Доплата не понадобится: доставка уже оплачена. Когда заказ будет готов, придёт письмо.`,
          button: "Открыть заказ",
        };
      }
      return {
        subject: `Предоплата по заказу ${no} получена`,
        heading: "Мастер начал плести",
        intro: `Предоплата получена, спасибо! Мастер плетёт ваше изделие${props.leadTime ? `, срок изготовления — ${props.leadTime}` : ""}. Когда оно будет готово, придёт письмо с доплатой.`,
        button: "Открыть заказ",
      };
    case "awaiting_balance":
      if (props.deliveryQuoteNeeded) {
        return {
          subject: `Изделие по заказу ${no} готово`,
          heading: "Изделие готово!",
          intro: `Ваше изделие готово. Выберите на странице заказа пункт выдачи Ozon, и сайт сразу посчитает доставку. Доплата — ${rubles(balanceOf(props))} и доставка${due} — после неё мастер отправит заказ.`,
          button: "Выбрать пункт выдачи",
        };
      }
      return {
        subject: `Изделие по заказу ${no} готово`,
        heading: "Изделие готово!",
        intro: `Ваше изделие готово. Внесите доплату ${rubles(balanceOf(props))}${due}${props.amountDelivery > 0 ? `, в неё входит доставка ${rubles(props.amountDelivery)}` : ""} — и мастер отправит заказ.`,
        button: "Внести доплату",
      };
    case "paid":
      return {
        subject: `Заказ ${no} оплачен`,
        heading: "Спасибо за заказ!",
        intro: `Оплата ${rubles(props.amountTotal)} получена. Заказ собирается и скоро уйдёт в доставку — следить за ним можно на странице заказа.`,
        button: "Открыть заказ",
      };
    case "ready_to_ship":
      if (fullPrepayment) {
        return {
          subject: `Изделия по заказу ${no} готовы`,
          heading: "Изделия готовы",
          intro:
            "Ваши изделия готовы. Мастер упакует их и передаст в доставку Ozon — номер отправления появится на странице заказа.",
          button: "Открыть заказ",
        };
      }
      return {
        subject: `Заказ ${no} оплачен полностью`,
        heading: "Заказ оплачен",
        intro:
          "Доплата получена, спасибо! Мастер упакует изделие и отправит его. Номер отправления появится на странице заказа.",
        button: "Открыть заказ",
      };
    case "shipped":
      return {
        subject: `Заказ ${no} отправлен`,
        heading: "Заказ в пути",
        intro: props.trackingNumber
          ? "Заказ отправлен. По номеру отправления ниже можно следить за доставкой."
          : "Заказ отправлен. Подробности доставки — на странице заказа.",
        button: "Открыть заказ",
      };
    case "ready_for_pickup":
      return {
        subject: `Заказ ${no} ждёт в пункте выдачи`,
        heading: "Заказ в пункте выдачи",
        intro: props.ozonDelivery
          ? "Ваш заказ прибыл в пункт выдачи и ждёт вас. Адрес пункта — на странице заказа, штрихкод для получения — в приложении Ozon."
          : "Ваш заказ прибыл в пункт выдачи и ждёт вас. Как его получить, подскажет служба доставки: обычно нужен номер отправления или код из SMS.",
        button: "Открыть заказ",
      };
    case "delivered":
      return {
        subject: `Заказ ${no} получен`,
        heading: "Заказ у вас",
        intro:
          "Заказ доставлен. Надеемся, изделие вас порадует! Спасибо, что выбрали Stariva.",
        button: "Открыть заказ",
      };
    case "declined":
      return {
        subject: `Заявка ${no} отклонена`,
        heading: "Заявка отклонена",
        intro:
          "К сожалению, мастер не сможет выполнить эту заявку. Оплата по ней не списывалась.",
        button: "Открыть заказ",
      };
    case "canceled":
      return {
        subject: `Заказ ${no} отменён`,
        heading: "Заказ отменён",
        intro:
          "Заказ отменён. Если вы уже вносили оплату, мастер свяжется с вами, чтобы вернуть деньги.",
        button: "Открыть заказ",
      };
    case "refunded":
      return {
        subject: `Деньги за заказ ${no} возвращены`,
        heading: "Деньги возвращены",
        intro:
          "Деньги за заказ возвращены. Срок зачисления на карту зависит от банка — обычно это несколько дней.",
        button: "Открыть заказ",
      };
  }
}

/** Тема письма о статусе заказа. */
export function orderEmailSubject(props: StarivaOrderEmailProps): string {
  return `${copy(props).subject} — Stariva`;
}

/** Строки «подпись — значение» под вступлением: суммы, сроки, трек-номер. */
function facts(props: StarivaOrderEmailProps): [string, string][] {
  const rows: [string, string][] = [];
  const fullPrepayment =
    props.depositAmount !== null &&
    props.depositAmount > 0 &&
    props.depositAmount === props.amountTotal;
  switch (props.status) {
    case "in_production":
      if (fullPrepayment) {
        rows.push(["Оплачено", rubles(props.amountTotal)]);
        if (props.amountDelivery > 0) {
          rows.push(["В том числе доставка", rubles(props.amountDelivery)]);
        }
        if (props.leadTime) rows.push(["Срок изготовления", props.leadTime]);
      }
      break;
    case "awaiting_deposit":
      if (fullPrepayment) {
        rows.push(["К оплате", rubles(props.amountTotal)]);
        if (props.amountDelivery > 0) {
          rows.push(["В том числе доставка", rubles(props.amountDelivery)]);
        }
      } else {
        rows.push(["Стоимость заказа", rubles(props.amountTotal)]);
        rows.push(["Предоплата", rubles(props.depositAmount ?? 0)]);
        if (props.amountDelivery === 0) {
          rows.push(["Доставка", "посчитаем, когда изделие будет готово"]);
        }
      }
      if (props.leadTime) rows.push(["Срок изготовления", props.leadTime]);
      break;
    case "awaiting_balance":
      rows.push(["Стоимость заказа", rubles(props.amountTotal)]);
      rows.push(["Предоплата внесена", rubles(props.depositAmount ?? 0)]);
      if (props.amountDelivery > 0) {
        rows.push(["В том числе доставка", rubles(props.amountDelivery)]);
      }
      rows.push([
        "К доплате",
        props.deliveryQuoteNeeded
          ? `${rubles(balanceOf(props))} и доставка Ozon`
          : rubles(balanceOf(props)),
      ]);
      break;
    case "shipped":
    case "ready_for_pickup":
      if (props.trackingNumber) {
        rows.push(["Номер отправления", props.trackingNumber]);
      }
      break;
    case "declined":
      if (props.declineReason) rows.push(["Причина", props.declineReason]);
      break;
  }
  return rows;
}

const cell = { fontSize: 14, lineHeight: "22px" } as const;

/**
 * Письмо покупателю о смене статуса заказа на товары: что произошло, что
 * делать дальше и ссылка на страницу заказа. Без props показывает
 * демонстрационную заявку для предпросмотра шаблона.
 */
export default function StarivaOrderEmail(
  props: StarivaOrderEmailProps = {
    status: "awaiting_deposit",
    orderNumber: 1042,
    orderUrl: "https://stariva.ru/order/abc",
    items: [
      {
        name: "Ёлка макраме 60 см",
        quantity: 1,
        image:
          "https://cdn.stariva.ru/products/bb7d512f-fca4-4596-b151-8a7d08e2c1e3/2a7c81f8b4a78cc2.jpg",
      },
    ],
    amountTotal: 640000,
    amountDelivery: 40000,
    depositAmount: 300000,
    leadTime: "2–3 недели",
    paymentDueLabel: "16 октября",
    trackingNumber: null,
    declineReason: null,
    deliveryQuoteNeeded: false,
  },
) {
  const text = copy(props);
  const rows = facts(props);

  return (
    <StarivaLayout
      previewText={text.subject}
      heading={text.heading}
      intro={text.intro}
      buttonLabel={text.button}
      buttonUrl={props.orderUrl}
      footnote="Чтобы открыть заказ, введите телефон, который указали при оформлении. Если остались вопросы, напишите на info@stariva.ru."
    >
      {rows.length > 0 && (
        <Section
          style={{
            marginTop: 32,
            padding: "16px 22px",
            borderRadius: 12,
            background: colors.offWhite,
            border: `1px solid ${colors.lightGrey}`,
          }}
        >
          {rows.map(([label, value]) => (
            <Text key={label} style={{ ...cell, margin: "4px 0" }}>
              <span style={{ color: colors.textGrey }}>{label}: </span>
              <span style={{ color: colors.nearBlack, fontWeight: 500 }}>
                {value}
              </span>
            </Text>
          ))}
        </Section>
      )}
      {props.items.length > 0 && (
        <Section style={{ marginTop: 32 }}>
          <Text style={{ ...labelCaps, margin: "0 0 8px" }}>
            Заказ №{props.orderNumber}
          </Text>
          {props.items.map((item, index) => (
            <Row
              // biome-ignore lint/suspicious/noArrayIndexKey: позиции могут совпадать по названию
              key={index}
              style={{ borderTop: `1px solid ${colors.lightGrey}` }}
            >
              <Column
                style={{ width: THUMB + 16, padding: "12px 16px 12px 0" }}
              >
                {item.image ? (
                  <Img
                    src={item.image}
                    alt={item.name}
                    width={THUMB}
                    height={THUMB}
                    style={{
                      display: "block",
                      width: THUMB,
                      height: THUMB,
                      objectFit: "cover",
                      borderRadius: 8,
                      background: colors.offWhite,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: THUMB,
                      height: THUMB,
                      borderRadius: 8,
                      background: colors.offWhite,
                    }}
                  />
                )}
              </Column>
              <Column style={{ verticalAlign: "middle" }}>
                <Text
                  style={{
                    ...cell,
                    margin: 0,
                    fontFamily: fonts.sans,
                    color: colors.nearBlack,
                  }}
                >
                  {item.name}
                </Text>
                {item.quantity > 1 && (
                  <Text style={{ ...cell, margin: 0, color: colors.textGrey }}>
                    {item.quantity} шт.
                  </Text>
                )}
              </Column>
            </Row>
          ))}
        </Section>
      )}
    </StarivaLayout>
  );
}
