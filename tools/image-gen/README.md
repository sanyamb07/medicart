# OneTrueDose image generation

New images from text prompts, made with OpenAI's Images API
(`POST /v1/images/generations`, model `gpt-image-2.6-sunburst`). This
endpoint only generates. It takes no input image, so it cannot edit or reuse
an existing photo.

## Key (one time, in your own terminal)

```
mkdir -p ~/.config/onetruedose
( umask 077; read -rsp "OpenAI API key: " k; printf '%s' "$k" > ~/.config/onetruedose/openai-key; echo )
```

The script reads the key from that file and never prints or logs it. Never
paste the key into a chat.

## Generate one image

```
node tools/image-gen/generate.mjs --concept test --name list-at-the-table \
  --size 1536x864 --quality medium \
  --prompt-file tools/image-gen/prompts/test-01-list-at-the-table.txt
```

- Add `--dry-run` to see the request without calling the API.
- Images are saved as new files in `docs/design/assets/generated/hero/<concept>/`.
  An existing file is never overwritten.
- Each image is logged in `tools/image-gen/log.jsonl`: model, size, quality,
  prompt, token usage, cost and file.
- One image per run. Several images need `--n <k> --allow-batch`, and that
  needs the owner's approval first.

## Sizes

- Desktop hero: `1536x864` (16:9), or up to `2560x1440`.
- Phone hero: `864x1536` (9:16), or `1024x1536`.

Both edges must be multiples of 16, and the aspect ratio must be between 1:3
and 3:1.

## Rules for prompts

- No medicine packaging, labels or pills: real packs come from the catalogue.
- No logos, no readable text, no white coats looking at the camera, and no
  premises OneTrueDose doesn't operate.
