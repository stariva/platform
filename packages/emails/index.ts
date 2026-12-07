import OtpSignInEmail from "./emails/otp-sign-in";
import ResetPasswordEmail from "./emails/reset-password";
import StarivaChangeEmailEmail from "./emails/stariva-change-email";
import StarivaMagicLinkEmail from "./emails/stariva-magic-link";
import StarivaOrderEmail from "./emails/stariva-order";
import StarivaOrderUnpaidEmail from "./emails/stariva-order-unpaid";
import StarivaReceiptEmail from "./emails/stariva-receipt";
import StarivaResetPasswordEmail from "./emails/stariva-reset-password";
import StarivaSignInCodeEmail from "./emails/stariva-sign-in-code";
import StarivaVerifyEmail from "./emails/stariva-verify-email";
import StarivaWorkshopEmail from "./emails/stariva-workshop";
import StarivaWorkshopBriefEmail from "./emails/stariva-workshop-brief";
import StarivaWorkshopUnpaidEmail from "./emails/stariva-workshop-unpaid";
import WelcomeEmail from "./emails/welcome";

export { sendWorkshopBriefEmail, type WorkshopBriefFile } from "./brief";
export {
  CAMPAIGN_MAX_ATTEMPTS,
  type CampaignBatchResult,
  sendCampaignBatch,
  sendCampaignTest,
} from "./campaign";
export {
  campaignEmail,
  campaignLinks,
  previewSource,
  renderCampaignHtml,
} from "./campaign-email";
export {
  CAMPAIGN_TEMPLATE_IDS,
  type CampaignTemplateField,
  type CampaignTemplateId,
  campaignButtonUrl,
  campaignParamsError,
  campaignTemplateList,
  isCampaignTemplateId,
} from "./campaign-templates";
export {
  isOrderEmailStatus,
  ORDER_EMAIL_STATUSES,
  type OrderEmailItem,
  type OrderEmailStatus,
  type StarivaOrderEmailProps,
} from "./emails/stariva-order";
export {
  orderUnpaidEmailSubject,
  type StarivaOrderUnpaidEmailItem,
  type StarivaOrderUnpaidEmailProps,
} from "./emails/stariva-order-unpaid";
export {
  type StarivaSignInCodeEmailProps,
  signInCodeSubject,
} from "./emails/stariva-sign-in-code";
export type {
  StarivaWorkshopEmailProps,
  WorkshopEmailKind,
} from "./emails/stariva-workshop";
export {
  type StarivaWorkshopUnpaidEmailProps,
  workshopUnpaidEmailSubject,
} from "./emails/stariva-workshop-unpaid";
export { sendKitAccessEmail } from "./kit-access";
export { wasEmailSent } from "./log";
export { sendOrderStatusEmail } from "./order";
export { isOzonDeliveryOrder, type OrderEmailOrder } from "./order-email";
export {
  type EmailEventsSyncResult,
  isPostboxEventsConfigured,
  syncPostboxEvents,
} from "./postbox-sync";
export { isEmailConfigured } from "./providers";
export { sendReceiptEmail } from "./receipt";
export { type EmailAttachment, sendEmail, sendEmailHtml } from "./send";
export {
  OtpSignInEmail,
  ResetPasswordEmail,
  StarivaChangeEmailEmail,
  StarivaMagicLinkEmail,
  StarivaOrderEmail,
  StarivaOrderUnpaidEmail,
  StarivaReceiptEmail,
  StarivaResetPasswordEmail,
  StarivaSignInCodeEmail,
  StarivaVerifyEmail,
  StarivaWorkshopBriefEmail,
  StarivaWorkshopEmail,
  StarivaWorkshopUnpaidEmail,
  WelcomeEmail,
};
