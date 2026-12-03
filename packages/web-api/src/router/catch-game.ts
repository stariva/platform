import { logger } from "@stariva/config";
import { catchGame } from "../procedures";

const leaderboard = catchGame.leaderboard.handler(
  async ({ input, context, errors }) => {
    try {
      return await context.services.catchGame.leaderboard(input);
    } catch (error) {
      logger.error("catch_game.leaderboard_failed");
      throw errors.CATCH_GAME_UNAVAILABLE({ cause: error });
    }
  },
);

const register = catchGame.register.handler(
  async ({ input, context, errors }) => {
    let result: Awaited<ReturnType<typeof context.services.catchGame.register>>;
    try {
      result = await context.services.catchGame.register(input);
    } catch (error) {
      logger.error("catch_game.register_failed");
      throw errors.CATCH_GAME_UNAVAILABLE({ cause: error });
    }
    if (result === "nickname_taken") throw errors.CATCH_GAME_NICKNAME_TAKEN();
    return result;
  },
);

const me = catchGame.me.handler(async ({ input, context, errors }) => {
  let result: Awaited<ReturnType<typeof context.services.catchGame.me>>;
  try {
    result = await context.services.catchGame.me(input);
  } catch (error) {
    logger.error("catch_game.me_failed");
    throw errors.CATCH_GAME_UNAVAILABLE({ cause: error });
  }
  if (!result) throw errors.CATCH_GAME_PLAYER_NOT_FOUND();
  return result;
});

const startRound = catchGame.startRound.handler(
  async ({ input, context, errors }) => {
    let result: Awaited<
      ReturnType<typeof context.services.catchGame.startRound>
    >;
    try {
      result = await context.services.catchGame.startRound(input);
    } catch (error) {
      logger.error("catch_game.start_round_failed");
      throw errors.CATCH_GAME_UNAVAILABLE({ cause: error });
    }
    if (!result) throw errors.CATCH_GAME_PLAYER_NOT_FOUND();
    return result;
  },
);

const finishRound = catchGame.finishRound.handler(
  async ({ input, context, errors }) => {
    let result: Awaited<
      ReturnType<typeof context.services.catchGame.finishRound>
    >;
    try {
      result = await context.services.catchGame.finishRound(input);
    } catch (error) {
      logger.error("catch_game.finish_round_failed");
      throw errors.CATCH_GAME_UNAVAILABLE({ cause: error });
    }
    if (result === "player_not_found") {
      throw errors.CATCH_GAME_PLAYER_NOT_FOUND();
    }
    if (result === "invalid_round") throw errors.CATCH_GAME_ROUND_INVALID();
    return result;
  },
);

export const catchGameRouter = {
  leaderboard,
  register,
  me,
  startRound,
  finishRound,
};
