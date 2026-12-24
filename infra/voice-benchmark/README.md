# Voice benchmark

Compares two versions of the API on the same spoken requests. Results and what
they do and don't show: `docs/VOICE.md`.

**The generated voices are simulated.** Whisper stands in for the browser's
speech service, which cannot be run automatically. For real evidence, add
recordings of real people (below).

Keep the data outside the repository: `export VOICE_DATA=~/voice-data`.

```sh
mkdir -p $VOICE_DATA && cp *.py $VOICE_DATA/
docker run -d --name voice-bench --cpus 9 --memory 5g -v $VOICE_DATA:/w -w /w python:3.12-slim sleep infinity
docker exec voice-bench pip install faster-whisper piper-tts numpy soundfile scipy
docker exec voice-bench python models.py                    # about 1 GB
# cat.txt: name|substance|strength|company, one product a line, from the database
docker exec voice-bench python gen.py 97 test               # seed, set name
docker exec voice-bench python rec.py test small plain 0 1  # part 0 of 1; run parts side by side to go faster
python3 score.py test small 8112 8111                       # new API port, old API port
```

Start both APIs on the same copy of the catalogue, with
`AI_HELPER_ENABLED=true` and a high `AI_RATE_LIMIT_PER_HOUR`.

Tune on one seed and report on another.

## Real recordings

Ask each speaker for consent to use their voice for this test, and delete the
files afterwards. Never use customers' speech. Put 16 kHz mono wav files and
`list.csv` in `$VOICE_DATA/real/` (columns in `own.py`), then:

```sh
docker exec voice-bench python own.py
docker exec voice-bench python rec.py real small plain 0 1
python3 score.py real small 8112 8111
```
