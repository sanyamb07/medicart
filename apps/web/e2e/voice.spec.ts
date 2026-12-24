import { expect, test, type Page } from "@playwright/test";

// The microphone, with a stand-in for the browser's speech recognition that
// plays the awkward things real ones do. No audio and no API needed.
interface Fake {
  sessions: number;
  live: boolean;
  langs: string[];
  begin(): void;
  hear(words: string, final?: boolean): void;
  /** Android: one event whose results all repeat from the start. */
  results(list: [string, boolean][]): void;
  fail(code: string): void;
  end(): void;
}
declare global {
  interface Window {
    mic: Fake;
  }
}

async function open(page: Page, opts: { manualStart?: boolean; android?: boolean; path?: string } = {}) {
  const heard: string[] = [];
  const cors = () => ({ "access-control-allow-origin": new URL(page.url()).origin, "access-control-allow-credentials": "true" });
  await page.route("**/api/v1/ai/status", (r) => r.fulfill({ headers: cors(), json: { data: { enabled: true, photos: false } } }));
  await page.route("**/api/v1/ai/ask", (r) => {
    if (r.request().method() !== "POST") return r.continue();
    heard.push(/name="message"\r\n\r\n([\s\S]*?)\r\n--/.exec(r.request().postDataBuffer()?.toString("utf8") ?? "")?.[1] ?? "");
    return r.fulfill({ headers: cors(), json: { data: { kind: "request", readBy: "rules", items: [], notes: [], unreadable: "" } } });
  });
  await page.addInitScript(({ manualStart, android }) => {
    if (android) Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile" });
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => new MediaStream() } });
    /* eslint-disable @typescript-eslint/no-explicit-any */
    let cur: any;
    let list: [string, boolean][] = [];
    const emit = (from: number) => cur.onresult?.({ resultIndex: from, results: list.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f })) });
    const mic: Fake = {
      sessions: 0,
      live: false,
      langs: [],
      begin: () => cur.onstart?.(),
      hear: (w, f = false) => {
        if (list.length && !list[list.length - 1][1]) list.pop();
        list.push([w, f]);
        emit(list.length - 1);
      },
      results: (l) => {
        list = l;
        emit(0);
      },
      fail: (error) => cur.onerror?.({ error }),
      end: () => {
        mic.live = false;
        cur.onend?.();
      },
    };
    window.mic = mic;
    (window as any).SpeechRecognition = (window as any).webkitSpeechRecognition = class {
      lang = "";
      start() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        cur = this;
        list = [];
        mic.sessions++;
        mic.live = true;
        mic.langs.push(this.lang);
        if (!manualStart) setTimeout(() => (this as any).onstart?.(), 10);
      }
      stop() {
        setTimeout(() => cur === this && mic.live && mic.end(), 20);
      }
      abort() {
        this.stop();
      }
    };
  }, opts);
  await page.goto(opts.path ?? "/ai");
  if (opts.path) return heard; // the test taps the search microphone itself
  await page.getByRole("button", { name: "Speak your medicines" }).click();
  await page.waitForFunction(() => window.mic.sessions === 1);
  return heard;
}
const stop = (page: Page) => page.getByRole("button", { name: "Stop listening" }).click();
const listening = (page: Page) => page.getByText("Listening", { exact: true });

test("says it is listening only once the microphone is really on", async ({ page }) => {
  await open(page, { manualStart: true });
  await page.waitForTimeout(300);
  await expect(listening(page)).toBeHidden();
  await page.evaluate(() => window.mic.begin());
  await expect(listening(page)).toBeVisible();
});

test("words on screen are kept when the browser never marks them final", async ({ page }) => {
  const heard = await open(page);
  await page.evaluate(() => window.mic.hear("Dolo 650 two strips"));
  await expect(page.getByText("Dolo 650 two strips")).toBeVisible();
  await stop(page);
  await expect.poll(() => heard).toEqual(["Dolo 650 two strips"]);
});

test("keeps listening when the browser stops at a short pause", async ({ page }) => {
  const heard = await open(page);
  await page.evaluate(() => {
    window.mic.hear("Dolo 650 two strips", true);
    window.mic.end();
  });
  await page.waitForFunction(() => window.mic.sessions === 2, undefined, { timeout: 3000 });
  await page.evaluate(() => window.mic.hear("Pan 40 five strips", true));
  await stop(page);
  await expect.poll(() => heard).toEqual(["Dolo 650 two strips Pan 40 five strips"]);
});

test("a slow start is not an error: it listens again", async ({ page }) => {
  const heard = await open(page);
  await page.evaluate(() => {
    window.mic.fail("no-speech");
    window.mic.end();
  });
  await page.waitForFunction(() => window.mic.sessions === 2, undefined, { timeout: 3000 });
  await expect(page.getByRole("alert")).toBeHidden();
  await page.evaluate(() => window.mic.hear("Pan 40", true));
  await stop(page);
  await expect.poll(() => heard).toEqual(["Pan 40"]);
});

test("Android's repeated results are not repeated in the list", async ({ page }) => {
  const heard = await open(page, { android: true });
  await page.evaluate(() => {
    window.mic.results([["Dolo", true]]);
    window.mic.results([["Dolo", true], ["Dolo 650", true]]);
    window.mic.results([["Dolo", true], ["Dolo 650", true], ["Dolo 650 two strips", true]]);
  });
  await stop(page);
  await expect.poll(() => heard).toEqual(["Dolo 650 two strips"]);
});

test("finishes by itself after a longer silence", async ({ page }) => {
  const heard = await open(page);
  await page.evaluate(() => window.mic.hear("Dolo 650", true));
  await expect.poll(() => heard, { timeout: 9000 }).toEqual(["Dolo 650"]);
});

test("a blocked microphone says so and does not retry", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    window.mic.fail("not-allowed");
    window.mic.end();
  });
  await expect(page.getByRole("alert")).toContainText("blocked");
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.mic.sessions)).toBe(1);
});

test.describe("a phone in India set to US English", () => {
  test.use({ locale: "en-US", timezoneId: "Asia/Kolkata" });
  test("listens for Indian English", async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => window.mic.langs[0])).toBe("en-IN");
  });
});

// The same microphone in the search box, on every page and on the home page.
const searchMic = (page: Page, nth: "first" | "last" = "first") =>
  page.getByRole("button", { name: "Search by voice: say your medicines" }).locator("visible=true")[nth]();
const sessions = (page: Page, n: number) => page.waitForFunction((k) => window.mic.sessions === k, n, { timeout: 3000 });

for (const [where, nth] of [["header", "first"], ["home page", "last"]] as const) {
  test(`${where} search: hears a whole list with pauses and looks it up`, async ({ page }) => {
    const heard = await open(page, { path: "/" });
    await searchMic(page, nth).click();
    await sessions(page, 1);
    await expect(page.getByText("Listening… say your medicines")).toBeVisible();
    await page.evaluate(() => {
      window.mic.hear("Dolo 650 two strips", true);
      window.mic.end();
    });
    await sessions(page, 2);
    await page.evaluate(() => window.mic.hear("Pan 40 five strips"));
    await expect(page.getByText("Dolo 650 two strips Pan 40 five strips")).toBeVisible();
    await stop(page);
    await expect(page).toHaveURL(/\/ai\?/);
    await expect.poll(() => heard).toEqual(["Dolo 650 two strips Pan 40 five strips"]);
  });
}

test("search suggestions don't cover what is being heard", async ({ page }) => {
  await open(page, { path: "/products" });
  await page.getByRole("combobox").locator("visible=true").first().click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await searchMic(page).click();
  await expect(page.getByText("Listening… say your medicines")).toBeVisible();
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("search microphone works again on the assistant page", async ({ page }) => {
  const heard = await open(page, { path: "/ai?q=Dolo%20650&via=voice" });
  await expect.poll(() => heard).toEqual(["Dolo 650"]);
  for (const n of [1, 2]) {
    await searchMic(page).click();
    await sessions(page, n);
    await page.evaluate(() => window.mic.hear("Pan 40", true));
    await stop(page);
    await expect.poll(() => heard.length).toBe(n + 1);
  }
  expect(heard).toEqual(["Dolo 650", "Pan 40", "Pan 40"]);
});

test("starting one microphone stops the other", async ({ page }) => {
  await open(page); // the assistant's own microphone is listening
  await searchMic(page).click();
  await sessions(page, 2);
  await expect(page.getByRole("button", { name: "Speak your medicines" })).toBeVisible();
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.mic.sessions)).toBe(2);
});

test("the language chosen on the assistant page is used in search too", async ({ page }) => {
  await open(page, { path: "/ai" });
  await page.getByLabel("Speech language").selectOption("hi-IN");
  await page.goto("/products");
  await searchMic(page).click();
  await sessions(page, 1);
  expect(await page.evaluate(() => window.mic.langs[0])).toBe("hi-IN");
});
