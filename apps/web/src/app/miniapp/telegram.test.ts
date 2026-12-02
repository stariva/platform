import { afterEach, expect, test } from "bun:test";
import {
  bindTelegramBack,
  initializeTelegramMiniApp,
  type TelegramWebApp,
} from "./telegram";

type MockWindow = EventTarget & {
  Telegram?: { WebApp?: TelegramWebApp };
};

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(
  globalThis,
  "document",
);

function installWindow(): MockWindow {
  const win: MockWindow = new EventTarget();
  Object.defineProperty(globalThis, "window", {
    value: win,
    configurable: true,
  });
  return win;
}

afterEach(() => {
  if (originalWindow) {
    Object.defineProperty(globalThis, "window", originalWindow);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
  if (originalDocument) {
    Object.defineProperty(globalThis, "document", originalDocument);
  } else {
    Reflect.deleteProperty(globalThis, "document");
  }
});

test("BackButton ждёт загрузки Telegram bridge и отключается вместе с экраном", () => {
  const win = installWindow();
  const calls: string[] = [];
  const button: NonNullable<TelegramWebApp["BackButton"]> = {
    show: () => calls.push("show"),
    hide: () => calls.push("hide"),
    onClick: () => calls.push("onClick"),
    offClick: () => calls.push("offClick"),
  };

  const unbind = bindTelegramBack(() => {});
  expect(calls).toEqual([]);

  win.Telegram = { WebApp: { initData: "", BackButton: button } };
  win.dispatchEvent(new Event("stariva:telegram-ready"));

  expect(calls).toEqual(["onClick", "show"]);
  unbind();
  expect(calls).toEqual(["onClick", "show", "offClick", "hide"]);
});

test("BackButton подключается сразу, если bridge уже загружен", () => {
  installWindow();
  const calls: string[] = [];
  window.Telegram = {
    WebApp: {
      initData: "",
      BackButton: {
        show: () => calls.push("show"),
        hide: () => calls.push("hide"),
        onClick: () => calls.push("onClick"),
        offClick: () => calls.push("offClick"),
      },
    },
  };

  const unbind = bindTelegramBack(() => {});
  expect(calls).toEqual(["onClick", "show"]);
  unbind();
  expect(calls).toEqual(["onClick", "show", "offClick", "hide"]);
});

test("initializeTelegramMiniApp сообщает экрану, что bridge готов", () => {
  const win = installWindow();
  const darkToggles: boolean[] = [];
  Object.defineProperty(globalThis, "document", {
    value: {
      documentElement: {
        classList: {
          toggle: (_name: string, force: boolean) => darkToggles.push(force),
        },
      },
    },
    configurable: true,
  });
  win.Telegram = {
    WebApp: {
      initData: "",
      colorScheme: "dark",
      isVersionAtLeast: () => false,
    },
  };
  let readyEvents = 0;
  win.addEventListener("stariva:telegram-ready", () => {
    readyEvents += 1;
  });

  initializeTelegramMiniApp();

  expect(readyEvents).toBe(1);
  expect(darkToggles).toEqual([true]);
});

test("цвет шапки задаётся только с Telegram 6.9: раньше hex бросает", () => {
  installWindow();
  Object.defineProperty(globalThis, "document", {
    value: { documentElement: { classList: { toggle: () => {} } } },
    configurable: true,
  });
  const calls: string[] = [];
  window.Telegram = {
    WebApp: {
      initData: "",
      isVersionAtLeast: (version) => version === "6.1",
      setHeaderColor: () => calls.push("header"),
      setBackgroundColor: () => calls.push("background"),
    },
  };
  let readyEvents = 0;
  window.addEventListener("stariva:telegram-ready", () => {
    readyEvents += 1;
  });

  initializeTelegramMiniApp();

  expect(calls).toEqual(["background"]);
  expect(readyEvents).toBe(1);
});
