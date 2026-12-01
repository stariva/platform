export const NEW_YEAR_EXAMPLES = [
  {
    src: "/images/new-year/examples-tree.webp",
    alt: "Красно-молочные новогодние фигурки с народными узорами на ёлке",
  },
  {
    src: "/images/new-year/examples-hands.webp",
    alt: "Новогодняя фигурка в руке на фоне ёлки и гирлянды",
  },
  {
    src: "/images/new-year/examples-table.webp",
    alt: "Новогодние фигурки на деревянном столе среди еловых ветвей",
  },
  {
    src: "/images/new-year/examples-closeup.webp",
    alt: "Петух и резной наличник крупным планом на деревянной поверхности",
  },
  {
    src: "/images/new-year/examples-cozy.webp",
    alt: "Новогодние украшения на столе рядом со свечой, книгой и чашкой какао",
  },
] as const;

export const NEW_YEAR_VIDEOS = {
  wide: {
    src: "/videos/new-year/star-in-hands.mp4",
    poster: "/videos/new-year/star-in-hands-poster.webp",
    label:
      "Красная новогодняя звезда с молочным орнаментом в руках на фоне ёлки",
    title: "Форма и объём",
    text: "Фигурка в руке — видно настоящий масштаб и тёплый красный оттенок в домашнем свете.",
  },
  vertical: [
    {
      src: "/videos/new-year/kozlik-on-tree.mp4",
      poster: "/videos/new-year/kozlik-on-tree-poster.webp",
      label:
        "Красный козлик с молочным цветочным орнаментом висит на еловой ветке",
      title: "На ветке",
      text: "Как украшения смотрятся среди еловых лап в свете гирлянды.",
    },
    {
      src: "/videos/new-year/kozlik-in-hands.mp4",
      poster: "/videos/new-year/kozlik-in-hands-poster.webp",
      label:
        "Красный козлик с молочным цветочным орнаментом в руках на фоне подарочной коробки",
      title: "В руках",
      text: "Рельефная фактура и двухцветный узор крупным планом.",
    },
  ],
} as const;

export const NEW_YEAR_PACKAGING = [
  {
    src: "/images/new-year/gift-box-closed.webp",
    alt: "Закрытая красная подарочная коробка с молочным растительным орнаментом и надписью «Зимний уют»",
    title: "Готова к вручению",
    text: "Закрытая коробка выглядит как самостоятельный подарок — дополнительно упаковывать её не нужно.",
  },
  {
    src: "/images/new-year/gift-box-open.webp",
    alt: "Красная выдвижная подарочная коробка, приоткрытая вместе с внутренним ложементом для украшений",
    title: "Выдвижной ящик",
    text: "Крышка сдвигается в сторону и открывает аккуратный ряд ячеек для каждой фигурки.",
  },
  {
    src: "/images/new-year/gift-box-inside.webp",
    alt: "Открытая подарочная коробка с новогодними украшениями внутри индивидуальных ячеек",
    title: "Фигурки на своих местах",
    text: "Внутри украшения разложены по отдельным углублениям, чтобы не соприкасаться в дороге.",
  },
] as const;

export const NEW_YEAR_DESCRIPTION =
  "Готовые наборы маленьких историй для вашей ёлки. Украшения с народными орнаментами и праздничная упаковка.";
// VK и старые клиенты Telegram не умеют WebP в превью ссылок — отдаём JPEG
export const NEW_YEAR_OG_IMAGE = "/images/new-year/og-russkaya-skazka.jpg";
