import {
  accessCode,
  accessCodesList,
  issueAccessCode,
  orderAccess,
  removeAccessCode,
} from "./access-codes";
import { sendBrief, sendMissingBriefs } from "./brief";
import { byId, videos } from "./by-id";
import { confirmBoosty } from "./confirm-boosty";
import { issueBoostyReceipt } from "./issue-boosty-receipt";
import { sendKitAccess } from "./kit-access";
import { list } from "./list";
import { livemasterPdf } from "./livemaster-pdf";
import { materialUrl } from "./material-url";
import { ordersList } from "./orders";
import { presignUpload } from "./presign-upload";
import { remove } from "./remove";
import { removeOrder } from "./remove-order";
import { removeViews } from "./remove-views";
import { save } from "./save";
import { setLessonVideo } from "./set-lesson-video";
import { uploadImage } from "./upload-image";
import { videoUrl } from "./video-url";
import { viewsList } from "./views";

export const adminWorkshopsRouter = {
  list,
  byId,
  videos,
  orders: ordersList,
  confirmBoosty,
  issueBoostyReceipt,
  views: viewsList,
  save,
  remove,
  removeOrder,
  removeViews,
  presignUpload,
  setLessonVideo,
  materialUrl,
  videoUrl,
  livemasterPdf,
  uploadImage,
  sendBrief,
  sendMissingBriefs,
  sendKitAccess,
  accessCodes: accessCodesList,
  accessCode,
  orderAccess,
  issueAccessCode,
  removeAccessCode,
};
