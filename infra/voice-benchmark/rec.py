# Recognises the clips of a set with Whisper, keeping its 4 other guesses.
# usage (in the container): rec.py SET MODEL plain|hint PART PARTS
import json,sys,time,re
from faster_whisper import WhisperModel
import soundfile as sf
from faster_whisper.tokenizer import Tokenizer
import ctranslate2,numpy as np
name,model,hint,k,n=sys.argv[1],sys.argv[2],sys.argv[3]=="hint",int(sys.argv[4]),int(sys.argv[5])
idx=json.load(open(f"/w/audio/{name}/index.json"))
idx=idx[k::n]
m=WhisperModel(f"/w/models/{model}",device="cpu",compute_type="int8",cpu_threads=3)
words=json.load(open("/w/vocab.json")) if hint else []
out=[]
for c in idx:
    lang="fr" if c["accent"]=="FR-native" else "en"; tok=Tokenizer(m.hf_tokenizer,True,task="transcribe",language=lang)
    a=sf.read(c["file"],dtype="float32")[0]; t=time.time(); f=m.feature_extractor(a); f=f[:, :3000] if f.shape[1]>=3000 else np.pad(f,((0,0),(0,3000-f.shape[1])))
    enc=m.encode(f); p=[]
    if words: p=[tok.sot_prev]+tok.encode(" "+", ".join(words))[:200]
    p+=list(tok.sot_sequence)+[tok.no_timestamps]
    r=m.model.generate(enc,[p],beam_size=5,num_hypotheses=5,max_length=min(448,len(p)+90),suppress_blank=True)[0]
    out.append(dict(id=c["id"],hyp=[tok.decode([x for x in s if x<tok.eot]).strip() for s in r.sequences_ids],lat=time.time()-t))
json.dump(out,open(f"/w/audio/{name}/{model}-{'hint' if hint else 'plain'}-{k}.json","w"))
