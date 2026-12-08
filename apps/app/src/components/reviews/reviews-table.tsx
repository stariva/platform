"use client";

import type { ReviewVideo } from "@stariva/db/schema";
import {
  Badge,
  Button,
  Input,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from "@stariva/ui";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useConfirm } from "~/components/confirm-dialog";
import { orpc } from "~/orpc/react";
import {
  type ReviewProductOption,
  ReviewProductsPicker,
} from "./review-products-picker";

export interface AdminReview {
  id: string;
  source: "ozon" | "avito" | "site";
  rating: number;
  text: string;
  reviewerName: string;
  productOfferId: string | null;
  productTitle: string | null;
  productIds: string[];
  photos: string[];
  videos: ReviewVideo[];
  reviewedAt: string;
  /** Версия отзыва: публикуем только ту, что видна в таблице */
  updatedAt: string;
  published: boolean;
  showPhotos: boolean;
  /** Отзыв участницы о мастер-классе из кабинета */
  workshopSlug: string | null;
}

type Filter = "all" | "published" | "hidden" | "workshops" | "unlinked";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "published", label: "На сайте" },
  { id: "hidden", label: "Скрытые" },
  { id: "workshops", label: "Мастер-классы" },
  { id: "unlinked", label: "Без товара" },
];

const SOURCE_LABELS: Record<AdminReview["source"], string | null> = {
  ozon: "Ozon",
  avito: "Авито",
  site: null,
};

function matchesFilter(review: AdminReview, filter: Filter) {
  switch (filter) {
    case "published":
      return review.published;
    case "hidden":
      return !review.published;
    case "workshops":
      return review.workshopSlug !== null;
    case "unlinked":
      return review.workshopSlug === null && review.productIds.length === 0;
    default:
      return true;
  }
}

/** Ozon отдаёт уменьшенную копию по префиксу wc200 — для миниатюр хватает. */
function thumbnail(src: string) {
  return src.replace(
    /^(https:\/\/ir\.ozone\.ru\/s3\/[^/]+\/)(?!wc\d+\/)/,
    "$1wc200/",
  );
}

/** Маленькая ссылка на видео с кадром-превью, если Ozon его отдал. */
function VideoThumb({ video }: { video: ReviewVideo }) {
  return (
    <a
      href={video.url}
      target="_blank"
      rel="noopener noreferrer"
      className="relative block h-14 w-14 overflow-hidden rounded bg-black"
      aria-label="Открыть видео из отзыва"
    >
      {video.previewUrl ? (
        // biome-ignore lint/performance/noImgElement: миниатюра из внешнего CDN без оптимизации
        <img
          src={video.previewUrl}
          alt=""
          className="h-full w-full object-cover opacity-80"
          loading="lazy"
        />
      ) : null}
      <span className="absolute inset-0 grid place-items-center text-white drop-shadow">
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="ml-0.5 h-5 w-5"
          aria-hidden="true"
        >
          <path d="M8 5.5v13l11-6.5-11-6.5Z" />
        </svg>
      </span>
    </a>
  );
}

const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" });

/**
 * Server refresh может прийти с данными, снятыми до завершения локальной правки.
 * Локальная строка сохраняется при равном или более новом updatedAt; удалённая не возвращается.
 */
function mergeRefreshedReviews(
  incoming: AdminReview[],
  current: AdminReview[],
  removedIds: ReadonlySet<string>,
): AdminReview[] {
  const currentById = new Map(current.map((review) => [review.id, review]));
  return incoming
    .filter((review) => !removedIds.has(review.id))
    .map((review) => {
      const local = currentById.get(review.id);
      if (
        local &&
        Date.parse(local.updatedAt) >= Date.parse(review.updatedAt)
      ) {
        return local;
      }
      return review;
    });
}

/**
 * Отзывы с переключателями «показывать на сайте» и «показывать фото» и
 * привязкой к товарам каталога.
 */
export function ReviewsTable({
  initialReviews,
  products,
}: {
  initialReviews: AdminReview[];
  products: ReviewProductOption[];
}) {
  const router = useRouter();
  const [reviews, setReviews] = useState(initialReviews);
  const [filter, setFilter] = useState<Filter>("all");
  const removedReviewIds = useRef(new Set<string>());

  // Refresh после синхронизации может быть старше уже подтверждённой локальной
  // правки, поэтому сливаем по версии строки, а не перезаписываем таблицу целиком.
  useEffect(() => {
    setReviews((current) =>
      mergeRefreshedReviews(initialReviews, current, removedReviewIds.current),
    );
  }, [initialReviews]);

  const syncOzon = useMutation({
    ...orpc.admin.reviews.syncOzon.mutationOptions(),
    onSuccess: (result) => {
      if (!result.ran) {
        const message =
          result.error === "request_failed"
            ? `Ozon отклонил синхронизацию: ${result.errorMessage ?? "неизвестная ошибка"}`
            : result.error === "not_configured"
              ? "Синхронизация не настроена — проверьте адрес сайта, секрет и ключи Ozon Seller API"
              : "Витрина не ответила — попробуйте синхронизацию ещё раз";
        toast.error(message);
        // Часть отзывов могла сохраниться до сетевого обрыва даже без полного результата
        router.refresh();
        return;
      }
      const parts = [
        `прочитано ${result.scanned}`,
        result.created > 0 && `новых ${result.created}`,
        result.updated > 0 && `обновлено ${result.updated}`,
        result.unlinked > 0 && `без товара ${result.unlinked}`,
        result.failed > 0 && `не загружено ${result.failed}`,
        result.partial && "запись оборвалась — повторите синхронизацию",
      ]
        .filter(Boolean)
        .join(", ");
      const message = `Ozon: ${parts}`;
      if (result.partial || result.failed > 0 || result.unlinked > 0) {
        toast.warning(message);
      } else {
        toast.success(message);
      }
      if ((result.created > 0 || result.updated > 0) && !result.revalidated) {
        toast.warning(
          "Отзывы сохранены. На сайте изменения появятся в течение часа",
        );
      }
      router.refresh();
    },
    onError: (error: Error) =>
      toast.error(error.message || "Синхронизация не удалась"),
  });

  const update = useMutation({
    ...orpc.admin.reviews.update.mutationOptions(),
    onSuccess: ({ review, revalidated }) => {
      toast.success(
        revalidated
          ? "Сохранено, сайт обновлён"
          : "Сохранено. На сайте изменение появится в течение часа",
      );
      setReviews((current) =>
        current.map((r) =>
          r.id === review.id
            ? {
                ...r,
                ...review,
                reviewedAt: review.reviewedAt.toISOString(),
                updatedAt: review.updatedAt.toISOString(),
              }
            : r,
        ),
      );
    },
    onError: (error: Error) => toast.error(error.message || "Не сохранилось"),
  });

  const setProducts = useMutation({
    ...orpc.admin.reviews.setProducts.mutationOptions(),
    onSuccess: ({ review, revalidated }) => {
      toast.success(
        revalidated
          ? "Товары сохранены, сайт обновлён"
          : "Товары сохранены. На сайте изменение появится в течение часа",
      );
      setReviews((current) =>
        current.map((r) =>
          r.id === review.id
            ? {
                ...review,
                reviewedAt: review.reviewedAt.toISOString(),
                updatedAt: review.updatedAt.toISOString(),
              }
            : r,
        ),
      );
    },
    onError: (error: Error) => toast.error(error.message || "Не сохранилось"),
  });

  const confirm = useConfirm();
  const remove = useMutation({
    ...orpc.admin.reviews.remove.mutationOptions(),
    onSuccess: ({ id, revalidated }) => {
      toast.success(
        revalidated
          ? "Отзыв удалён, сайт обновлён"
          : "Отзыв удалён. На сайте он пропадёт в течение часа",
      );
      removedReviewIds.current.add(id);
      setReviews((current) => current.filter((r) => r.id !== id));
    },
    onError: (error: Error) => toast.error(error.message || "Не удалилось"),
  });

  const mutationPending =
    update.isPending || remove.isPending || setProducts.isPending;
  const visible = reviews.filter((r) => matchesFilter(r, filter));
  const publishedCount = reviews.filter((r) => r.published).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(({ id, label }) => (
          <Button
            key={id}
            size="sm"
            variant={filter === id ? "default" : "outline"}
            onClick={() => setFilter(id)}
          >
            {label}
          </Button>
        ))}
        <span className="text-muted-foreground ml-2 text-sm">
          {reviews.length} всего · на сайте {publishedCount}
        </span>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={syncOzon.isPending || mutationPending}
          onClick={() => syncOzon.mutate()}
        >
          {syncOzon.isPending ? "Синхронизирую…" : "Синхронизировать с Ozon"}
        </Button>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">Медиа</TableHead>
              <TableHead>Отзыв</TableHead>
              <TableHead className="w-56">Товары</TableHead>
              <TableHead className="w-44">Подпись</TableHead>
              <TableHead className="w-24 text-center">На сайте</TableHead>
              <TableHead className="w-28 text-center">Медиа на сайте</TableHead>
              <TableHead className="w-28">
                <span className="sr-only">Действия</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-muted-foreground py-8 text-center"
                >
                  Отзывов нет
                </TableCell>
              </TableRow>
            )}
            {visible.map((review) => (
              <TableRow key={review.id}>
                <TableCell className="align-top">
                  {review.photos.length === 0 && review.videos.length === 0 ? (
                    <span className="text-muted-foreground text-xs">
                      без медиа
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {review.photos.map((src) => (
                        <a
                          key={src}
                          href={src}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {/* biome-ignore lint/performance/noImgElement: миниатюра из внешнего бакета без оптимизации */}
                          <img
                            src={thumbnail(src)}
                            alt="Фото из отзыва"
                            className="h-14 w-14 rounded object-cover"
                            loading="lazy"
                          />
                        </a>
                      ))}
                      {review.videos.map((video) => (
                        <VideoThumb key={video.url} video={video} />
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell className="max-w-[520px] align-top whitespace-normal">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span
                      role="img"
                      aria-label={`Оценка ${review.rating} из 5`}
                      className="text-amber-500"
                    >
                      {"★".repeat(review.rating)}
                      <span className="text-muted-foreground/40">
                        {"★".repeat(5 - review.rating)}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {dateFormat.format(new Date(review.reviewedAt))}
                    </span>
                    {SOURCE_LABELS[review.source] && (
                      <Badge variant="outline">
                        {SOURCE_LABELS[review.source]}
                      </Badge>
                    )}
                    {review.workshopSlug && (
                      <Badge variant="secondary">Мастер-класс</Badge>
                    )}
                    {review.productTitle && (
                      <span className="text-muted-foreground text-xs">
                        {review.productTitle}
                        {review.productOfferId && ` · ${review.productOfferId}`}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm whitespace-pre-line">
                    {review.text}
                  </p>
                </TableCell>
                <TableCell className="align-top whitespace-normal">
                  {review.workshopSlug ? (
                    <span className="text-muted-foreground text-xs">
                      На странице мастер-класса и в общих отзывах
                    </span>
                  ) : (
                    <ReviewProductsPicker
                      products={products}
                      selected={review.productIds}
                      disabled={setProducts.isPending || syncOzon.isPending}
                      onChange={(productIds) =>
                        setProducts.mutate({ id: review.id, productIds })
                      }
                    />
                  )}
                </TableCell>
                <TableCell className="align-top">
                  <Input
                    defaultValue={review.reviewerName}
                    maxLength={80}
                    disabled={update.isPending || syncOzon.isPending}
                    aria-label="Подпись автора"
                    onBlur={(event) => {
                      const name = event.target.value.trim();
                      if (name === "") {
                        event.target.value = review.reviewerName;
                      } else if (name !== review.reviewerName) {
                        update.mutate({ id: review.id, reviewerName: name });
                      }
                    }}
                  />
                </TableCell>
                <TableCell className="text-center align-top">
                  <Switch
                    checked={review.published}
                    disabled={update.isPending || syncOzon.isPending}
                    aria-label="Показывать отзыв на сайте"
                    onCheckedChange={(published) =>
                      update.mutate({
                        id: review.id,
                        published,
                        expectedUpdatedAt: review.updatedAt,
                      })
                    }
                  />
                </TableCell>
                <TableCell className="text-center align-top">
                  <Switch
                    checked={review.showPhotos}
                    disabled={
                      update.isPending ||
                      syncOzon.isPending ||
                      (review.photos.length === 0 && review.videos.length === 0)
                    }
                    aria-label="Показывать фото и видео на сайте"
                    onCheckedChange={(showPhotos) =>
                      update.mutate({ id: review.id, showPhotos })
                    }
                  />
                </TableCell>
                <TableCell className="text-right align-top">
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Удалить отзыв: ${review.reviewerName}, ${dateFormat.format(new Date(review.reviewedAt))}`}
                    disabled={remove.isPending || syncOzon.isPending}
                    onClick={async () => {
                      if (
                        !(await confirm({
                          title: "Удалить отзыв?",
                          description: `Отзыв от ${review.reviewerName} будет удалён безвозвратно. Чтобы просто убрать его с сайта, снимите переключатель «На сайте».`,
                          confirmLabel: "Удалить",
                          destructive: true,
                        }))
                      ) {
                        return;
                      }
                      remove.mutate({ id: review.id });
                    }}
                  >
                    Удалить
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
