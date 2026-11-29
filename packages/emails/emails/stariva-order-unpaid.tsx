import { Column, Img, Row, Section, Text } from "@react-email/components";
import { colors, fonts, labelCaps, StarivaLayout } from "./stariva-layout";

export interface StarivaOrderUnpaidEmailItem {
  name: string;
  quantity: number;
  image: string | null;
}

export interface StarivaOrderUnpaidEmailProps {
  orderNumber: number;
  /** Гостевая страница заказа; доступ подтверждается телефоном. */
  orderUrl: string;
  items: StarivaOrderUnpaidEmailItem[];
  /** Суммы в копейках. */
  amountTotal: number;
  amountDelivery: number;
  /** «2 декабря» — до какого дня заказ ждёт оплату. */
  paymentDueLabel: string | null;
}

const THUMB = 64;
const cell = { fontSize: 14, lineHeight: "22px" } as const;

const rubles = (kopecks: number) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(kopecks / 100);

export function orderUnpaidEmailSubject({
  orderNumber,
}: Pick<StarivaOrderUnpaidEmailProps, "orderNumber">): string {
  return `Оплата заказа №${orderNumber} не завершилась — Stariva`;
}

/**
 * Одно напоминание о брошенной оплате товарного заказа. Важно сказать, что
 * деньги не списались: человек мог закрыть ЮKassa на подтверждении банка и
 * теперь не понимать, оплатил он или нет. Без props — демонстрационные данные.
 */
export default function StarivaOrderUnpaidEmail(
  props: StarivaOrderUnpaidEmailProps = {
    orderNumber: 1042,
    orderUrl: "https://stariva.ru/order/abc",
    items: [
      {
        name: "Набор «Сказочный терем»",
        quantity: 1,
        image: null,
      },
    ],
    amountTotal: 177800,
    amountDelivery: 29900,
    paymentDueLabel: "2 декабря",
  },
) {
  return (
    <StarivaLayout
      previewText={`Заказ №${props.orderNumber} ещё можно оплатить`}
      heading="Оплата не завершилась"
      intro={`Здравствуйте, это Ольга. Вы оформили заказ №${props.orderNumber}, но оплата не прошла до конца — деньги не списались. Заказ пока сохранён. Завершить оплату можно по кнопке ниже: на странице заказа нажмите «Оплатить», и сайт создаст новую ссылку на ЮKassa.`}
      buttonLabel="Перейти к оплате"
      buttonUrl={props.orderUrl}
      footnote="Чтобы открыть заказ, введите телефон, который указали при оформлении. Если передумали, ничего делать не нужно — больше напоминать не буду."
    >
      <Section
        style={{
          marginTop: 32,
          padding: "16px 22px",
          borderRadius: 12,
          background: colors.offWhite,
          border: `1px solid ${colors.lightGrey}`,
        }}
      >
        <Text style={{ ...cell, margin: "4px 0" }}>
          <span style={{ color: colors.textGrey }}>К оплате: </span>
          <span style={{ color: colors.nearBlack, fontWeight: 500 }}>
            {rubles(props.amountTotal)}
          </span>
        </Text>
        {props.amountDelivery > 0 && (
          <Text style={{ ...cell, margin: "4px 0" }}>
            <span style={{ color: colors.textGrey }}>
              В том числе доставка:{" "}
            </span>
            <span style={{ color: colors.nearBlack, fontWeight: 500 }}>
              {rubles(props.amountDelivery)}
            </span>
          </Text>
        )}
        {props.paymentDueLabel && (
          <Text style={{ ...cell, margin: "4px 0" }}>
            <span style={{ color: colors.textGrey }}>Оплатить до: </span>
            <span style={{ color: colors.nearBlack, fontWeight: 500 }}>
              {props.paymentDueLabel}
            </span>
          </Text>
        )}
      </Section>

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
