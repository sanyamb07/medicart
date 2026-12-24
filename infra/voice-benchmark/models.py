from huggingface_hub import hf_hub_download, snapshot_download
import json
base={"en_US-lessac-medium":"en/en_US/lessac/medium","en_US-ryan-medium":"en/en_US/ryan/medium","en_GB-vctk-medium":"en/en_GB/vctk/medium","en_US-l2arctic-medium":"en/en_US/l2arctic/medium","fr_FR-siwis-medium":"fr/fr_FR/siwis/medium","fr_FR-tom-medium":"fr/fr_FR/tom/medium"}
for n,p in base.items():
    for e in (".onnx",".onnx.json"): hf_hub_download("rhasspy/piper-voices",f"{p}/{n}{e}",local_dir="/w/models/piper")
for m in ("base","small"): snapshot_download(f"Systran/faster-whisper-{m}",local_dir=f"/w/models/{m}")
import glob
for f in glob.glob("/w/models/piper/**/*.json",recursive=True):
    d=json.load(open(f)); 
    if d.get("num_speakers",1)>1: print(f.split("/")[-1],d["speaker_id_map"])
