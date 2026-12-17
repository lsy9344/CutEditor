// GA 초기화를 node에서 시험하려고 window·document를 잠깐 흉내 낸다.
type FakeLocation = { hostname: string; search: string; origin: string };

export const withFakeBrowser = (location: FakeLocation, run: (fakeWindow: Record<string, unknown>) => void) => {
  const fakeWindow: Record<string, unknown> = { location, addEventListener: () => {}, setTimeout: () => 0 };
  Object.assign(globalThis, { window: fakeWindow, document: { readyState: "loading", referrer: "" } });
  try {
    run(fakeWindow);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
  }
};

// dataLayer에 쌓인 gtag 명령(arguments)을 배열로 읽는다.
export const readGtagCommands = (fakeWindow: Record<string, unknown>) =>
  (fakeWindow.dataLayer as ArrayLike<unknown>[]).map((entry) => Array.from(entry));
