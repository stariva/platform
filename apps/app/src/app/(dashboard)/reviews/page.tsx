import { SiteHeader } from "~/components/layout";
import { ReviewsTable } from "~/components/reviews/reviews-table";
import { api } from "~/orpc/server";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const [reviews, products] = await Promise.all([
    api.admin.reviews.list(),
    api.admin.products.list(),
  ]);

  return (
    <>
      <SiteHeader title="Отзывы" />
      <div className="space-y-4 px-4 pb-10 lg:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Отзывы</h1>
          <p className="text-muted-foreground text-sm">
            На сайте виден только тот отзыв, у которого включён переключатель.
            Фото, видео и имя покупателя — его персональные данные: включайте
            их, если он согласен на публикацию, а иначе оставьте отзыв без
            медиа. Отзыв виден на карточках привязанных товаров; без товара —
            только в общих блоках «Отзывы о Stariva».
          </p>
          <p className="text-muted-foreground mt-2 text-sm">
            Отзывы о мастер-классах участницы оставляют в кабинете, разрешив
            публикацию текста, подписи и фото. Новый или изменённый отзыв скрыт,
            пока его не включат здесь. На сайте он появится на странице
            мастер-класса и в общих отзывах.
          </p>
        </div>
        <ReviewsTable
          initialReviews={reviews.map((review) => ({
            ...review,
            reviewedAt: review.reviewedAt.toISOString(),
            updatedAt: review.updatedAt.toISOString(),
          }))}
          products={products.map(({ id, name, ozonOfferId }) => ({
            id,
            name,
            ozonOfferId,
          }))}
        />
      </div>
    </>
  );
}
