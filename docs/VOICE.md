# Voice input

How speaking a medicine list works on OneTrueDose, why it is built this way,
and how well it does. The two microphones (search box and `/ai`) share one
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

### Adding a language

Add it to `SPEECH_LANGS` in `speech.ts`. If requests in it are not in English
words, add a word list like `french.go` and use it in `prepare` (`voice.go`).

## Privacy

- We never receive audio. The browser turns speech into text, using its
  maker's service (Google for Chrome, Microsoft for Edge, Apple for Safari).
- The API receives the text, the other guesses and the language. The other
  guesses are not sent once the buyer has corrected the words.
- There is no speech API key, so none can leak. Nothing is used for training.
