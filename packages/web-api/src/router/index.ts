import { os } from "../orpc";
import { accountRouter } from "./account";
import { adminRouter } from "./admin";
import { cartRouter } from "./cart";
import { catchGameRouter } from "./catch-game";
import { checkoutRouter } from "./checkout";
import { formsRouter } from "./forms";
import { jobsRouter } from "./jobs";
import { ordersRouter } from "./orders";
import { workshopsRouter } from "./workshops";

/** `os.router` сверяет реализацию с контрактом ещё и в рантайме. */
export const webRouter = os.router({
  jobs: jobsRouter,
  admin: adminRouter,
  account: accountRouter,
  forms: formsRouter,
  orders: ordersRouter,
  cart: cartRouter,
  catchGame: catchGameRouter,
  checkout: checkoutRouter,
  workshops: workshopsRouter,
});

export type WebRouter = typeof webRouter;
