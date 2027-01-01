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

/* The assistant chat's microphone. */
const chatHeaders = (page: Page) => ({ "access-control-allow-origin": new URL(page.url()).origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "*" });
async function openChat(page: Page, reply: object) {
  const chats: string[] = [];
  // Phones open the chat where a visitor can: the round button is hidden on
  // the catalogue and product pages there (SupportChat BUSY_BOTTOM, so it never
  // covers Add to quote; the header's AI link leads to the finder instead), and
  // shown on pages such as Categories.
  const phone = (page.viewportSize()?.width ?? 1280) < 768;
  const heard = await open(page, { path: phone ? "/categories" : "/products" });
  await page.route("**/api/v1/support/config", (r) =>
    r.fulfill({ headers: chatHeaders(page), json: { data: { enabled: true, welcome: "Hello", quickActions: ["How do I request a quotation?"], channels: [], categories: [], reportTypes: [], staffAlerts: false } } }),
  );
  await page.route("**/api/v1/support/chat", (r) => {
    if (r.request().method() !== "POST") return r.fulfill({ status: 204, headers: chatHeaders(page) });
    chats.push(r.request().postDataJSON().message);
    return r.fulfill({ headers: chatHeaders(page), json: { data: { suggestions: [], links: [], answered: true, ...reply } } });
  });
  await page.route("**/api/v1/ai/ask", (r) => {
    const body = r.request().postDataBuffer()?.toString("utf8") ?? "";
    const all = (n: string) => [...body.matchAll(new RegExp(`name="${n}"\\r\\n\\r\\n([^\\r]*)`, "g"))].map((m) => m[1]);
    heard.push([all("message")[0], all("source")[0], all("lang")[0], ...all("alt")].join("|"));
    const product = { id: "p1", slug: "telma-40mg", name: "TELMA 40MG", strength: "40MG", requiresPrescription: true };
    const item = { asWritten: "tell ma 40", read: "tell ma · 40", qty: 2, qtyUnit: "box", confidence: "high", match: "possible", confirm: "choose", unclear: "I heard “tell ma”. Did you mean Telma?", products: [product] };
    return r.fulfill({ headers: chatHeaders(page), json: { data: { kind: "request", readBy: "rules", items: [item], notes: [] } } });
  });
  await page.reload();
  const launcher = page.getByRole("button", { name: "Ask OneTrueDose AI" });
  await page.locator("h1").first().waitFor();
  // Only the quote-only site has the assistant chat; its quote list link says which site this is.
  test.skip((await page.locator('a[href="/quote"]').count()) === 0, "this site has no assistant chat");
  await launcher.click();
  const chat = page.getByRole("dialog", { name: /assistant/ });
  const mic = chat.getByRole("button", { name: "Speak your question or medicines" });
  const speak = async (words: string, others: string[] = []) => {
    const n = await page.evaluate(() => window.mic.sessions);
    await mic.click();
    await sessions(page, n + 1);
    await expect(chat.getByText("Listening… say your medicines or your question")).toBeVisible();
    await page.evaluate(([w, o]) => window.mic.hear(w as string, true, o as string[]), [words, others] as const);
    await chat.getByRole("button", { name: "Stop listening" }).click();
    await expect(chat.getByText("Is this what you said?")).toBeVisible();
  };
  return { chat, mic, speak, chats, heard };
}

test("chat microphone: a misheard medicine is asked about, and goes on to the finder", async ({ page }) => {
  const { chat, speak, chats, heard } = await openChat(page, { text: "I looked these up.", names: ["tell ma 40"], action: "find_medicines", kind: "medicine_redirect" });
  await speak("tell ma 40 two boxes", ["Telma 40 two boxes"]);
  expect([chats, heard]).toEqual([[], []]); // nothing is sent before it is checked
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByText("Did you mean Telma?")).toBeVisible();
  await expect(chat.getByText("2 boxes")).toBeVisible();
  expect(chats).toEqual(["tell ma 40 two boxes"]);
  expect(heard).toEqual(["tell ma 40 two boxes|voice|en-IN|Telma 40 two boxes"]);
  await chat.getByRole("link", { name: "Review and choose" }).click();
  await expect(page).toHaveURL(/\/ai\?/);
  await expect(page.getByRole("heading", { name: /Check your list/ })).toBeVisible(); // checked already: not asked twice
  expect(heard[1]).toBe(heard[0]);
});

test("chat microphone: words the chat can't place are tried as medicines", async ({ page }) => {
  const { chat, speak } = await openChat(page, { text: "I don't know that.", answered: false, action: "human", kind: "unanswered" });
  await speak("could you get me tell ma forty");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByText("Did you mean Telma?")).toBeVisible();
  await expect(chat.getByText("I don't know that.")).toBeHidden();
});

test("chat microphone: symptoms and questions keep the chat's own answer", async ({ page }) => {
  const { chat, speak, chats, heard } = await openChat(page, { text: "Call for help now.", kind: "emergency" });
  await speak("I have chest pain");
  await chat.getByRole("textbox", { name: "Your question" }).press("Enter");
  await expect(chat.getByText("Call for help now.")).toBeVisible();
  expect(chats).toEqual(["I have chest pain"]);
  expect(heard).toEqual([]);
});

test("chat microphone: corrected words are sent without the other guesses", async ({ page }) => {
  const { chat, speak, heard } = await openChat(page, { text: "I looked these up.", names: ["Telma 80"], kind: "medicine_redirect" });
  await speak("tell ma 40", ["Telma 40"]);
  await chat.getByRole("textbox", { name: "Your question" }).fill("Telma 80");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => heard).toEqual(["Telma 80|voice|en-IN"]);
});

test("chat microphone: stops when the chat is closed", async ({ page }) => {
  const { chat, mic } = await openChat(page, { text: "" });
  await mic.click();
  await sessions(page, 1);
  await chat.getByRole("button", { name: "Pause" }).click();
  await chat.getByRole("button", { name: "Resume" }).click();
  await sessions(page, 2);
  await chat.getByRole("button", { name: "Close chat" }).click();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => [window.mic.live, window.mic.sessions])).toEqual([false, 2]);
});
