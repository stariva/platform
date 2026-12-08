import type { ClientContext, RouterContractClient } from "@orpc/contract";
import { accountContract } from "./account";
import { adminContract } from "./admin";
import { cartContract } from "./cart";
import { catchGameContract } from "./catch-game";
import { checkoutContract } from "./checkout";
import { formsContract } from "./forms";
import { jobsContract } from "./jobs";
import { ordersContract } from "./orders";
import { workshopsContract } from "./workshops";

export {
  type AppRelease,
  type CatalogCourse,
  FilesUnavailableError,
  type LessonDetails,
  LessonNotFoundError,
  LessonNotReleasedError,
  type LessonSummary,
  type LessonVideo,
  type LessonVideoResult,
  MAX_REVIEW_PHOTO_BYTES,
  MAX_REVIEW_PHOTOS,
  MaterialNotFoundError,
  type MaterialUrlResult,
  type MobileCourse,
  type MobileCourses,
  PasswordSetFailedError,
  ReviewPhotoInvalidError,
  ReviewUnavailableError,
  setPasswordInputSchema,
  VideoNotUploadedError,
  VideoRateLimitedError,
  type WorkshopReview,
} from "./account";
export {
  AdminNotConfiguredError,
  type MadeToOrderParcel,
  madeToOrderParcelSchema,
  OzonNotConfiguredError,
  OzonRequestFailedError,
  type OzonReviewSyncResult,
  type OzonStockPullResult,
  type OzonStockPushResult,
} from "./admin";
export { CatalogUnavailableError } from "./cart";
export {
  CATCH_GAME_DURATION_MS,
  CATCH_GAME_LEADERBOARD_LIMIT,
  CATCH_GAME_ROUND_EXPIRES_MS,
  type CatchGameFinishRoundInput,
  type CatchGameLeaderboard,
  type CatchGameLeaderboardEntry,
  CatchGameNicknameTakenError,
  type CatchGamePlayer,
  CatchGamePlayerNotFoundError,
  CatchGameRoundInvalidError,
  CatchGameUnavailableError,
  catchGameLeaderboardEntrySchema,
  catchGameLeaderboardSchema,
  catchGameNicknameSchema,
  catchGamePlayerSchema,
  catchGamePlayerTokenSchema,
} from "./catch-game";
export {
  CheckoutCheckFailedError,
  type CheckoutQuote,
  type CreatedOrder,
  type CreateInstantMadeToOrderInput,
  type CreateOrderInput,
  DELIVERY_PHONE_ERROR,
  DeliveryNotAvailableError,
  DeliveryPriceChangedError,
  DeliveryUnavailableError,
  type InstantMadeToOrderQuote,
  type InstantPromoValidation,
  ItemsUnavailableError,
  isDeliveryPhone,
  MAX_MADE_TO_ORDER_LINES,
  MAX_MADE_TO_ORDER_QUANTITY,
  type MadeToOrderContactChannel,
  type MadeToOrderRequest,
  type MadeToOrderRequested,
  MinimumOrderNotMetError,
  madeToOrderContactChannelSchema,
  madeToOrderContactChannels,
  normalizeTelegramHandle,
  OptionsUnavailableError,
  OrderTotalChangedError,
  type PhoneCheck,
  ProductsPriceChangedError,
  PromoCodeInvalidError,
  type QuoteInput,
  TELEGRAM_HANDLE_ERROR,
  type ValidateInstantPromoInput,
} from "./checkout";
export {
  CustomOrderConflictError,
  type CustomOrderRequest,
  CustomOrderSaveFailedError,
  CustomOrderUnavailableError,
  customOrderRequestSchema,
  MAX_ORDER_PHOTO_BYTES,
  NewsletterFailedError,
} from "./forms";
export {
  AnalyticsFailedError,
  AnalyticsNotConfiguredError,
  AnalyticsPendingError,
  AttemptLostError,
  type EmailEventsSyncResult,
  JobsNotConfiguredError,
  OZON_PVZ_SYNC_TIMEOUTS,
  type OzonOrderDeliverySyncResult,
  type PagespeedResult,
  PlaylistMissingError,
  type ReminderSweepResult,
  RemindersFailedError,
  type SiteHealthFinding,
  type SiteHealthPageResult,
  StorageNotConfiguredError,
} from "./jobs";
export type { MadeToOrderDeliverySweepResult } from "./made-to-order";
export {
  DeliveryPointRequiredError,
  DeliveryPointUnavailableError,
  DeliveryQuoteFailedError,
  DeliveryQuoteUnavailableError,
  measurementEntrySchema,
  NothingToPayError,
  OrderDeliveryLockedError,
  type OrderDetails,
  OrderDetailsLockedError,
  type OrderItem,
  OrderNotFoundError,
  type OrderPaymentStep,
  type OrderView,
  PaymentCreateFailedError,
  PaymentOverdueError,
  PaymentsUnavailableError,
} from "./orders";
export type {
  CartEventInput,
  CartValidateInput,
  CartValidationLine,
  CheckoutLeadInput,
} from "./tracking";
export {
  cartEventInputSchema,
  cartValidateInputSchema,
  cartValidationLineSchema,
  cartValidationResponseSchema,
  checkoutLeadInputSchema,
} from "./tracking";
export type {
  ActivateBoostyInput,
  CreateWorkshopPaymentInput,
  RedeemWorkshopInput,
} from "./workshops";
export {
  activateBoostyInputSchema,
  BoostyActivationRateLimitedError,
  BoostyActivationUnavailableError,
  BoostyUnavailableError,
  BundleNotFoundError,
  createWorkshopPaymentInputSchema,
  redeemWorkshopInputSchema,
  WorkshopAlreadyOwnedError,
  WorkshopCodeInvalidError,
  WorkshopCodeNotFoundError,
  WorkshopCodeRateLimitedError,
  WorkshopCodeUsedError,
  WorkshopNotFoundError,
  WorkshopUnavailableError,
} from "./workshops";

/**
 * Контракт API витрины (stariva.ru). Только схемы и ошибки, без реализации:
 * его импортируют клиенты (воркер apps/jobs, админка, браузер), которым не нужны ни
 * база, ни ключи витрины. Реализация — в `@stariva/web-api`.
 */
export const webContract = {
  jobs: jobsContract,
  admin: adminContract,
  account: accountContract,
  cart: cartContract,
  catchGame: catchGameContract,
  forms: formsContract,
  orders: ordersContract,
  workshops: workshopsContract,
  checkout: checkoutContract,
};

export type WebContract = typeof webContract;

/** Клиент API витрины; `TContext` — контекст вызова для плагинов ссылки. */
export type WebClient<TContext extends ClientContext = Record<never, never>> =
  RouterContractClient<WebContract, TContext>;

/** Путь, по которому витрина отдаёт API (apps/web/src/app/api/rpc). */
export const WEB_RPC_PATH = "/api/rpc";
