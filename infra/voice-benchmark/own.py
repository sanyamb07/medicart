# Adds real recordings as a set named "real". Usage (in the container): own.py
# /w/real/ holds 16 kHz mono wav files and list.csv with the columns
#   file,accent,cond,text,name,strength,maker,qty,unit,kind
# text: the words that were said. kind: b (name is a brand) or g (a substance).
import csv,json,os
import soundfile as sf
out=[]
for i,r in enumerate(csv.DictReader(open("/w/real/list.csv",encoding="utf-8"))):
    f="/w/real/"+os.path.basename(r["file"]); a,sr=sf.read(f)
    if sr!=16000 or a.ndim!=1: raise SystemExit(f"{f}: needs 16 kHz mono (ffmpeg -i in -ar 16000 -ac 1 out.wav)")
    out.append(dict(id=i,cat="real",file=f,sec=len(a)/sr,accent=r["accent"],cond=r["cond"],text=r["text"],name=r["name"].lower(),strength=int(r["strength"]),maker=r["maker"],qty=int(r["qty"] or 0),unit=r["unit"],kind=r["kind"]))
os.makedirs("/w/audio/real",exist_ok=True); json.dump(out,open("/w/audio/real/index.json","w")); print(len(out),"recordings")
