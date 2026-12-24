# Sends the recognised words of a set to two running APIs (old, new) and compares what buyers would see.
# usage: python3 score.py SET MODEL [NEW_PORT] [OLD_PORT]   e.g. score.py test small 8112 8111
import json,sys,glob,re,os,urllib.request,uuid,time,collections
from concurrent.futures import ThreadPoolExecutor
name,model=sys.argv[1:3]; NP=int(sys.argv[3]) if len(sys.argv)>3 else 8112; OP=int(sys.argv[4]) if len(sys.argv)>4 else 8111
d=os.environ["VOICE_DATA"].rstrip("/")+"/"
idx={c["id"]:c for c in json.load(open(f"{d}audio/{name}/index.json"))}
H={h["id"]:h for f in glob.glob(f"{d}audio/{name}/{model}-plain-?.json") for h in json.load(open(f))}
gen={}; mk={}
for l in open(d+"cat.txt"):
    n,g,s,m=l.rstrip("\n").split("|"); gen.setdefault(n.lower(),set()).add(g.lower()); mk.setdefault(n.lower(),set()).add(m)
def ask(port,h,lang):
    b=uuid.uuid4().hex; F=[("message",h["hyp"][0]),("source","voice")]
    if port!=OP: F+=[("lang",lang)]+[("alt",a) for a in dict.fromkeys(h["hyp"][1:]) if a and a!=h["hyp"][0]]
    body="".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n' for k,v in F)+f"--{b}--\r\n"
    t=time.time()
    try:
        r=json.load(urllib.request.urlopen(urllib.request.Request(f"http://localhost:{port}/api/v1/ai/ask",body.encode(),{"Content-Type":f"multipart/form-data; boundary={b}"}),timeout=30))
        return r["data"]["items"] or [],time.time()-t
    except urllib.error.HTTPError as e: return ([] if e.code<500 else None),time.time()-t
num=lambda s:(re.findall(r"\d+(?:\.\d+)?",s or "") or [""])[0]
def right(p,c):
    n=p["name"].lower(); g=(p.get("genericName") or "").lower()
    return n.startswith(c["name"]) if c["kind"]=="b" else c["name"] in g or c["name"] in n
def judge(items,c):
    r=dict(first=0,offered=0,wrong=0,silent=0,strength=0,maker=0,qty=0)
    if not items: return r
    # the item that holds the medicine, else the first
    it=next((i for i in items if any(right(p,c) for p in i["products"])),items[0]); ps=it["products"]
    r["offered"]=int(any(right(p,c) for p in ps)); r["first"]=int(bool(ps) and right(ps[0],c))
    r["wrong"]=int(bool(ps) and not r["offered"]); r["silent"]=int(r["wrong"] and it.get("confirm")=="exact")
    r["strength"]=int(str(c["strength"]) in re.findall(r"\d+",it["read"]))
    r["maker"]=int(it.get("manufacturer","")==c["maker"] or bool(ps) and c["maker"] in mk.get(ps[0]["name"].lower(),set()))
    r["qty"]=int(it["qty"]==c["qty"])
    r["all"]=int(r["first"] and r["strength"] and (not c["qty"] or r["qty"]) and (not c["maker"] or r["maker"]))
    return r
def job(i):
    c,h=idx[i],H[i]; lang="fr-FR" if c["accent"]=="FR-native" else "en-GB"
    out={}
    for p,k in ((OP,"live"),(NP,"new")):
        items,t=ask(p,h,lang)
        if items is None: out[k]=dict(err=1,t=t); continue
        out[k]=dict(judge(items,c),t=t,items=[(x["read"],x["qty"],x.get("confirm"),[q["name"] for q in x["products"][:3]]) for x in items])
    return i,out
# Word and character errors of the recogniser itself; "forty" and "40", "milligrams" and "mg" count as the same.
N={w:i for i,w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split())}
N.update({w:10*i for i,w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split(),2)})
def plain(t):
    t=re.sub(r"(\d),(\d{3})",r"\1\2",t.lower()); t=re.sub(r"(\d)(mg|ml)\b",r"\1 mg",t); out=[]; v=None
    for w in re.findall(r"[^\W\d_]+|\d+",t)+[""]:
        if w in N: v=(v or 0)+N[w]; continue
        if w=="hundred" and v: v*=100; continue
        if w=="thousand" and v: v*=1000; continue
        if v is not None: out.append(str(v)); v=None
        out.append("mg" if re.match(r"milligram",w) else w)
    return [w for w in out if w]
def dist(a,b):
    p=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        c=[i]
        for j,y in enumerate(b,1): c.append(min(p[j]+1,c[-1]+1,p[j-1]+(x!=y)))
        p=c
    return p[-1]
if __name__=="__main__":
    with ThreadPoolExecutor(4) as ex: R=dict(ex.map(job,sorted(H)))
    os.makedirs(d+"scored",exist_ok=True)
    json.dump(R,open(f"{d}scored/{name}-{model}-{NP}.json","w"))
    def line(t,ids):
        ids=list(ids); n=len(ids)
        if not n: return
        o=[f"{t:12}{n:4}"]
        for m in ("offered","first","strength","wrong","silent","all"):
            o.append("%s %3d>%3d"%(m,*[round(100*sum(R[i][k].get(m,0) for i in ids)/n) for k in ("live","new")]))
        for m,f in (("maker","maker"),("qty","qty")):
            s=[i for i in ids if idx[i][f]]
            if s: o.append("%s %3d>%3d (%d)"%(m,*[round(100*sum(R[i][k].get(m,0) for i in s)/len(s)) for k in ("live","new")],len(s)))
        ref=[(plain(idx[i]["text"]),plain(H[i]["hyp"][0])) for i in ids]
        o.append("WER %3d CER %3d"%(100*sum(dist(a,b) for a,b in ref)/sum(len(a) for a,b in ref),100*sum(dist(" ".join(a)," ".join(b)) for a,b in ref)/sum(len(" ".join(a)) for a,b in ref)))
        print("  ".join(o))
    line("ALL",R)
    for f in ("accent","cat","cond"):
        for v in sorted({idx[i][f] for i in R}): line(v,[i for i in R if idx[i][f]==v])
    print("errors",sum("err" in R[i][k] for i in R for k in R[i]),"server ms live/new",*[round(1000*sum(R[i][k]["t"] for i in R)/len(R)) for k in ("live","new")],"recognise s",round(sum(H[i]["lat"] for i in R)/len(R),2))
    lost=[i for i in R if R[i]["live"].get("first") and not R[i]["new"].get("first")]
    print("empty transcripts",sum(not H[i]["hyp"][0].strip() for i in R),"of",len(R))
    print("LOST (old right, new not)",len(lost))
    for i in lost[:12]: print(" ",idx[i]["text"],"|",H[i]["hyp"][0],"|",R[i]["live"]["items"],"->",R[i]["new"].get("items"))
