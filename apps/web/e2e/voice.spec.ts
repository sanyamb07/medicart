import { expect, test, type Page } from "@playwright/test";

// The microphone, with a stand-in for the browser's speech recognition that
// plays the awkward things real ones do. No audio and no API needed.
interface Fake {
  sessions: number;
  live: boolean;
  langs: string[];
  begin(): void;
  /** The best guess, then the service's other guesses. */
  hear(words: string, final?: boolean, others?: string[]): void;
  sound(on: boolean): void;
  phrases: unknown[][];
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

/** Extra form fields of each request, in step with the words. */
const extras = new WeakMap<Page, { lang: string[]; alt: string[] }[]>();

async function open(page: Page, opts: { manualStart?: boolean; android?: boolean; path?: string; phrases?: "yes" | "refused" } = {}) {
  const heard: string[] = [];
  const cors = () => ({ "access-control-allow-origin": new URL(page.url()).origin, "access-control-allow-credentials": "true" });
  const more: { lang: string[]; alt: string[] }[] = [];
  extras.set(page, more);
  await page.route("**/api/v1/ai/vocabulary", (r) => r.fulfill({ headers: cors(), json: { data: ["Telma", "Atorvastatin"] } }));
  await page.route("**/api/v1/ai/status", (r) => r.fulfill({ headers: cors(), json: { data: { enabled: true, photos: false } } }));
  await page.route("**/api/v1/ai/ask", (r) => {
    if (r.request().method() !== "POST") return r.continue();
    const body = r.request().postDataBuffer()?.toString("utf8") ?? "";
    const field = (n: string) => [...body.matchAll(new RegExp(`name="${n}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`, "g"))].map((m) => m[1]);
    heard.push(field("message")[0] ?? "");
    more.push({ lang: field("lang"), alt: field("alt") });
    return r.fulfill({ headers: cors(), json: { data: { kind: "request", readBy: "rules", items: [], notes: [], unreadable: "" } } });
  });
  await page.addInitScript(({ manualStart, android, phrases }) => {
    if (android) Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile" });
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => new MediaStream() } });
    /* eslint-disable @typescript-eslint/no-explicit-any */
    let cur: any;
    let list: [string, boolean, string[]?][] = [];
    const emit = (from: number) => cur.onresult?.({ resultIndex: from, results: list.map(([t, f, o]) => Object.assign([t, ...(o ?? [])].map((transcript) => ({ transcript })), { isFinal: f })) });
    const mic: Fake = {
      sessions: 0,
      live: false,
      langs: [],
      begin: () => cur.onstart?.(),
      phrases: [],
      sound: (on) => (on ? cur.onsoundstart?.() : cur.onsoundend?.()),
      hear: (w, f = false, o = []) => {
        if (list.length && !list[list.length - 1][1]) list.pop();
        list.push([w, f, o]);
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
    if (phrases)
      (window as any).SpeechRecognitionPhrase = class {
        constructor(public phrase: string) {}
      };
    (window as any).SpeechRecognition = (window as any).webkitSpeechRecognition = class {
      lang = "";
      start() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        cur = this;
        list = [];
        mic.sessions++;
        mic.live = true;
        mic.langs.push(this.lang);
        mic.phrases.push(((this as any).phrases ?? []).map((p: any) => p.phrase));
        if (phrases === "refused" && (this as any).phrases?.length) {
          setTimeout(() => {
            (this as any).onerror?.({ error: "phrases-not-supported" });
            mic.end();
          }, 10);
          return;
        }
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
/** The words wait to be checked; this sends them. */
const find = (page: Page) => page.getByRole("button", { name: "Find my medicines" }).click();
const done = async (page: Page) => {
  await stop(page);
  await find(page);
};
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
  await done(page);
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
  await done(page);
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
  await done(page);
  await expect.poll(() => heard).toEqual(["Pan 40"]);
});

test("Android's repeated results are not repeated in the list", async ({ page }) => {
  const heard = await open(page, { android: true });
  await page.evaluate(() => {
    window.mic.results([["Dolo", true]]);
    window.mic.results([["Dolo", true], ["Dolo 650", true]]);
    window.mic.results([["Dolo", true], ["Dolo 650", true], ["Dolo 650 two strips", true]]);
  });
  await done(page);
  await expect.poll(() => heard).toEqual(["Dolo 650 two strips"]);
});

test("finishes by itself after a longer silence", async ({ page }) => {
  const heard = await open(page);
  await page.evaluate(() => window.mic.hear("Dolo 650", true));
  await expect(page.getByText("Is this what you said?")).toBeVisible({ timeout: 9000 });
  expect(heard).toEqual([]); // nothing is looked up until the buyer has checked it
  await find(page);
  await expect.poll(() => heard).toEqual(["Dolo 650"]);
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
    await find(page);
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
  await find(page);
  await expect.poll(() => heard).toEqual(["Dolo 650"]);
  for (const n of [1, 2]) {
    await searchMic(page).click();
    await sessions(page, n);
    await page.evaluate(() => window.mic.hear("Pan 40", true));
    await done(page);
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

test("the other guesses and the language go along, until the buyer corrects the words", async ({ page }) => {
  const heard = await open(page);
  await page.evaluate(() => {
    window.mic.hear("tell ma 40", true, ["Telma 40", "tell mark 40"]);
    window.mic.hear("two strips", true);
  });
  await done(page);
  await expect.poll(() => heard).toEqual(["tell ma 40 two strips"]);
  expect(extras.get(page)![0]).toEqual({ lang: ["en-IN"], alt: ["Telma 40 two strips", "tell mark 40 two strips"] });

  await page.getByRole("button", { name: "Speak your medicines" }).click();
  await sessions(page, 2);
  await page.evaluate(() => window.mic.hear("pan forty", true, ["pen forty"]));
  await stop(page);
  await page.getByPlaceholder(/Type or say/).fill("Pan 80");
  await find(page);
  await expect.poll(() => heard[1]).toBe("Pan 80");
  expect(extras.get(page)![1].alt).toEqual([]);
});

test("pause keeps the words, resume goes on, cancel forgets them", async ({ page }) => {
  const heard = await open(page);
  await page.evaluate(() => window.mic.hear("Dolo 650", true));
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await page.waitForFunction(() => !window.mic.live);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.mic.sessions)).toBe(1); // really off
  await page.getByRole("button", { name: "Resume" }).click();
  await sessions(page, 2);
  await expect(listening(page)).toBeVisible();
  await page.evaluate(() => window.mic.hear("Pan 40", true));
  await expect(page.getByText("Dolo 650 Pan 40")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Speak your medicines" })).toBeVisible();
  await expect(page.getByPlaceholder(/Type or say/)).toHaveValue("");
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.mic.live)).toBe(false);
  expect(heard).toEqual([]);
});

test("says so when no sound reaches the microphone", async ({ page }) => {
  await open(page);
  await expect(page.getByText("I can't hear anything yet.")).toBeVisible({ timeout: 8000 });
  await page.evaluate(() => window.mic.sound(true));
  await expect(page.getByText("I can't hear anything yet.")).toBeHidden();
});

test("catalogue names are given to browsers that take them", async ({ page }) => {
  await open(page, { phrases: "yes" });
  expect(await page.evaluate(() => window.mic.phrases[0])).toEqual(["Telma", "Atorvastatin"]);
});

test("a browser that refuses the names still listens", async ({ page }) => {
  await open(page, { phrases: "refused" });
  await sessions(page, 2);
  await expect(listening(page)).toBeVisible();
  expect(await page.evaluate(() => window.mic.phrases[1])).toEqual([]);
  // Asked once per browser: the next visit starts without the detour.
  await page.reload();
  await page.getByRole("button", { name: "Speak your medicines" }).click();
  await expect(listening(page)).toBeVisible();
  expect(await page.evaluate(() => [window.mic.sessions, window.mic.phrases[0]])).toEqual([1, []]);
});

test("an accent the browser lacks falls back to one it has", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    window.mic.fail("language-not-supported");
    window.mic.end();
  });
  await sessions(page, 2);
  expect(await page.evaluate(() => window.mic.langs)).toEqual(["en-IN", "en-GB"]);
});

for (const [who, locale, timezoneId, lang] of [
  ["New York", "en-US", "America/New_York", "en-US"],
  ["London, phone set to US English", "en-US", "Europe/London", "en-GB"],
  ["Sydney, phone set to US English", "en-US", "Australia/Sydney", "en-AU"],
  ["Toronto, phone set to US English", "en-US", "America/Toronto", "en-CA"],
  ["Paris", "fr-FR", "Europe/Paris", "fr-FR"],
  ["Paris, in English", "en-GB", "Europe/Paris", "en-GB"],
  ["Berlin", "de-DE", "Europe/Berlin", "en-GB"],
  ["Lagos", "en-US", "Africa/Lagos", "en-NG"],
] as const) {
  test.describe(who, () => {
    test.use({ locale, timezoneId });
    test(`is listened to as ${lang}`, async ({ page }) => {
      await open(page);
      expect(await page.evaluate(() => window.mic.langs[0])).toBe(lang);
    });
  });
}

test("a lost connection keeps the words, and trying again adds to the list", async ({ page }) => {
  const heard = await open(page);
  const alts: string[][] = [];
  await page.route("**/api/v1/ai/ask", (r) => {
    // As the page's own fake answers, with one medicine found.
    const said = r.request().postDataBuffer()?.toString("utf8").match(/name="message"\r\n\r\n([^\r]*)/)?.[1] ?? "";
    heard.push(said);
    alts.push([...(r.request().postDataBuffer()?.toString("utf8") ?? "").matchAll(/name="alt"\r\n\r\n([^\r]*)/g)].map((m) => m[1]));
    const item = { asWritten: said, read: said, qty: 1, qtyUnit: "strip", confidence: "high", match: "none", confirm: "none", products: [] };
    return r.fulfill({ headers: { "access-control-allow-origin": new URL(page.url()).origin, "access-control-allow-credentials": "true" }, json: { data: { items: [item], notes: [] } } });
  });
  await page.evaluate(() => window.mic.hear("Dolo 650", true));
  await done(page);
  await expect(page.getByRole("heading", { name: /Check your list/ })).toBeVisible();
  await page.route("**/api/v1/ai/ask", (r) => r.abort("internetdisconnected"), { times: 1 });
  await page.getByRole("button", { name: "Speak your medicines" }).click();
  await sessions(page, 2);
  await page.evaluate(() => window.mic.hear("Pan 40", true, ["Pen 40"]));
  await done(page);
  await expect(page.getByText("Is this what you said?")).toBeVisible();
  await expect(page.getByPlaceholder(/Type or say/)).toHaveValue("Pan 40");
  await find(page);
  await expect.poll(() => heard).toEqual(["Dolo 650", "Pan 40"]);
  expect(alts[1]).toEqual(["Pen 40"]);
  await expect(page.getByRole("heading", { name: /Check your list/ })).toContainText("2 medicines");
});
