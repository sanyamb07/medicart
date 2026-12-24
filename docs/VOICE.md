# Voice input

How speaking a medicine list works on OneTrueDose, why it is built this way,
and how well it does. The three microphones (search box, `/ai` and the assistant chat) share one
implementation.

## What went wrong before

| Cause | Effect |
|---|---|
| The browser's speech service does not know most medicine names | It writes words it knows: "tell ma" for Telma, "a tour of a statin" for atorvastatin |
| Only its first guess was used | A right second guess was thrown away |
| Everyone was listened to as Indian or US English unless they changed the menu | British, Australian and Canadian accents were misheard more |
| US names were not linked to the names listed here | "acetaminophen", "albuterol", "epinephrine" found nothing |
| Amounts were read only as "number + pack word", up to 999 | "two dozen", "a couple of boxes", "5,000 strips" became 1 |
| Companies were read as part of the medicine | "from Pfizer" was ignored or spoiled the match |
| The lookup ran the moment speech ended | A misheard word could not be corrected first |

Turning up microphone sensitivity would have helped none of these.

## How it works now

1. **Listening** (`apps/web/src/lib/speech.ts`): the browser's own speech
   recognition. The accent is chosen from the browser language and time zone;
   the menu overrides it. If the browser lacks that accent, British or US
   English is used. Up to five guesses are kept. Browsers that take word hints
   are given names from the live catalogue (`GET /api/v1/ai/vocabulary`).
2. **Checking**: the words wait in the text box. The buyer corrects them,
   says them again, clears them, or looks them up. Nothing is sent before that.
3. **Reading** (`services/api/internal/medai`): numbers, amounts, companies,
   self-corrections ("40, sorry, 80") and French are read by rules (`speech.go`,
   `voice.go`, `french.go`), then matched to the catalogue (`match.go`), with
   other official names of a substance (`names.go`).
4. **Sound matching** (`sound.go`): only for spoken items that were not found.
   Listed names that sound like the words are offered as "Did you mean…?".

Rules that must stay true:

- A name found by sound or by another guess is never chosen for the buyer.
- The buyer's words are kept with the item and can be sent as they are.
- The strength they said is never changed, and a similar name in another
  strength is not offered.
- A spoken name that matches exactly, but sounds like a different listed
  medicine in the same strength, must be confirmed.
- Typed text is never matched by sound.

The word list is built from the storefront's products, substances and
companies. Each API process checks once a minute whether products changed and
rebuilds it then. There is no list of brands to maintain by hand. The only
hand-kept lists are official substance synonyms (`names.go`) and French words
(`french.go`).

### The assistant chat

The chat answers first, by its own rules, so symptoms, emergencies and
questions are never treated as medicines. When it finds medicine names, or
cannot place the words and they hold a listed medicine with a number, the
words go through the same voice reading and the matches are shown. "Review and
choose" opens `/ai` with them already looked up. The microphone stops when the
chat closes.

### Adding a language

Add it to `SPEECH_LANGS` in `speech.ts`. If requests in it are not in English
words, add a word list like `french.go` and use it in `prepare` (`voice.go`).

## Privacy

- We never receive audio. The browser turns speech into text, using its
  maker's service (Google for Chrome, Microsoft for Edge, Apple for Safari).
- The API receives the text, the other guesses and the language. The other
  guesses are not sent once the buyer has corrected the words.
- There is no speech API key, so none can leak. Nothing is used for training.

## Choosing a speech service

Prices were looked up in December 2026, partly from third-party pages; check
them before buying. **None of the paid services was tested**: that needs an
account and key, which the project does not have.

| Service | Price found | Can be told our names | Notes |
|---|---|---|---|
| Browser (in use) | Free | Chrome/Edge 142+ expose it; many of their services refuse it, so we fall back | No Firefox. Accuracy is the browser maker's |
| [Deepgram Nova-3](https://deepgram.com/blog/introducing-nova-3-speech-to-text-api) | About [$0.005–0.009 a minute](https://diyai.io/ai-tools/speech-to-text/deepgram-pricing-2026/), names extra | About 100 per request | Streaming; a medical model exists, price not found |
| [OpenAI gpt-4o-transcribe](https://costgoat.com/pricing/openai-transcription) | About $0.006 a minute | Through a prompt | Reported to be replaced in 2027 (unconfirmed) |
| [Google Speech-to-Text V2](https://cloud.google.com/speech-to-text/pricing/) | $0.016 a minute (standard) | [1,000 phrases](https://docs.cloud.google.com/speech-to-text/v2/quotas) per request | Streaming; Chirp 3's own price not confirmed |
| [Azure Speech](https://azure.microsoft.com/en-us/pricing/details/speech/) | Not shown without a region; 5 free hours a month | Yes, limit not confirmed | Language detection costs extra |

Decision: stay with the browser for now. It is free and sends us no audio, and
in the benchmark most misheard names could be recovered from the catalogue
afterwards. That step stays useful with any service: they take 100 to 1,000
names, and the catalogue has more. If real recordings show the browser is the weak point, or Firefox
support is wanted, add a paid service as a second source behind the same
`Heard` value in `speech.ts`, with the key on the server and a daily limit.

## Benchmark, 24 December 2026

**These are simulated tests, not people.** Computer-generated voices spoke
requests built from the catalogue. The open recogniser Whisper stood in for
the browser's service, which cannot be automated, so Chrome, Edge and Safari
themselves were **not** measured. Read the numbers as "old against new on the
same words", not as what a buyer will get. Rerun it with real recordings:
`infra/voice-benchmark/README.md`.

Old = API 05d8bf1; new = this branch. 266 held-out
clips; the settings were chosen on 532 other clips. 5 of the 67 sentences
happen to be in both sets.

All figures are percentages, old → new.

| | Clips | Right medicine offered | Right one first | Strength | Company | Quantity | Wrong one suggested | Everything right | WER | CER |
|---|---|---|---|---|---|---|---|---|---|---|
| **All** | 266 | 12 → 78 | 12 → 73 | 70 → 77 | 0 → 67 | 42 → 71 | 1 → 8 | 7 → 60 | 45 | 22 |
| American | 32 | 25 → 91 | 25 → 81 | 88 → 88 | 0 → 75 | 90 → 90 | 3 → 0 | 19 → 72 | 31 | 12 |
| British | 36 | 11 → 86 | 11 → 75 | 69 → 81 | 0 → 100 | 20 → 80 | 0 → 8 | 3 → 69 | 40 | 19 |
| Australian | 37 | 8 → 76 | 8 → 76 | 76 → 84 | 0 → 100 | 54 → 77 | 0 → 5 | 5 → 68 | 32 | 14 |
| Canadian | 43 | 9 → 77 | 9 → 67 | 84 → 88 | 0 → 60 | 30 → 70 | 2 → 12 | 5 → 63 | 45 | 24 |
| Indian | 40 | 18 → 80 | 15 → 78 | 78 → 82 | 0 → 67 | 64 → 82 | 0 → 5 | 10 → 68 | 45 | 20 |
| Other non-native | 36 | 17 → 69 | 14 → 67 | 78 → 78 | 0 → 50 | 30 → 50 | 3 → 17 | 8 → 56 | 43 | 22 |
| French-accented English | 37 | 3 → 73 | 3 → 68 | 30 → 41 | 0 → 33 | 12 → 25 | 0 → 5 | 0 → 24 | 83 | 42 |
| French | 5 | 0 → 60 | 0 → 60 | 0 → 60 | – | 0 → 100 | 0 → 20 | 0 → 60 | 35 | 20 |
| Clear | 208 | 12 → 81 | 12 → 75 | 70 → 76 | 0 → 68 | 39 → 69 | 1 → 6 | 6 → 61 | 44 | 20 |
| Fast speech | 29 | 21 → 79 | 17 → 72 | 83 → 86 | 0 → 75 | 75 → 88 | 0 → 7 | 17 → 69 | 46 | 24 |
| Background noise | 29 | 3 → 55 | 3 → 52 | 62 → 72 | 0 → 50 | 25 → 75 | 0 → 21 | 0 → 45 | 55 | 32 |

By kind of request:

| | Clips | Right medicine offered | Right one first | Strength | Company | Quantity | Wrong one suggested | Everything right | WER | CER |
|---|---|---|---|---|---|---|---|---|---|---|
| Common names | 36 | 28 → 86 | 28 → 86 | 83 → 86 | – | – | 0 → 0 | 25 → 81 | 65 | 27 |
| Long, difficult names | 36 | 11 → 92 | 11 → 89 | 89 → 94 | – | – | 0 → 0 | 8 → 86 | 64 | 28 |
| Brand + strength only | 54 | 7 → 74 | 4 → 59 | 67 → 67 | – | – | 6 → 17 | 2 → 41 | 99 | 49 |
| “Do you have…” | 27 | 7 → 67 | 7 → 56 | 63 → 63 | – | – | 0 → 7 | 0 → 44 | 51 | 30 |
| With a company | 36 | 0 → 75 | 0 → 69 | 81 → 83 | 0 → 67 | – | 0 → 8 | 0 → 47 | 53 | 23 |
| With a quantity | 36 | 25 → 92 | 25 → 92 | 86 → 97 | – | 50 → 89 | 0 → 0 | 11 → 81 | 25 | 13 |
| Whole enquiry | 36 | 11 → 64 | 11 → 61 | 33 → 53 | – | 39 → 50 | 0 → 17 | 3 → 44 | 23 | 11 |
| French | 5 | 0 → 60 | 0 → 60 | 0 → 60 | – | 0 → 100 | 0 → 20 | 0 → 60 | 35 | 20 |

The same clips through a weaker recogniser (Whisper base, WER 53): right
medicine offered 10 → 66, everything right 5 → 50, wrong one suggested 4 → 12.

Wrong medicine pre-selected: 0 in both versions. Empty transcripts: 0 of 266.
Server time per request on a busy laptop: 0.15 s → 0.42 s. Whisper's own time
(8.7 s on a laptop processor) says nothing about a browser's speech service.

What the numbers show:

- The recogniser's own word errors (WER) are the same for both versions. The
  gain comes from what is done with the words.
- A wrong suggestion is always a question ("Did you mean…?"). Nothing wrong was
  ever pre-selected, and nothing the old version got right was lost.
- Weakest: background noise, whole sentences around a brand name, and heavy
  accents. Up to a fifth of noisy clips got a wrong suggestion.
- The French-accent voices are French voices reading English letters by French
  rules. They are far harder to follow than a real French speaker, and their
  score says little.
- "Failed recordings" covers empty transcripts only. Failures of a real
  microphone are covered by browser tests with a simulated recogniser
  (`apps/web/e2e/voice.spec.ts`).
- The limit for "sounds like" (`soundFloor`) was set at 0.70: 0.76 lost 8
  points of right suggestions to avoid 3 of wrong ones.
