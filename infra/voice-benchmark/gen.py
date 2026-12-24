# Builds the test sentences from the catalogue and speaks them with synthetic voices (SIMULATED speech, not people).
import json,random,re,sys,glob,os,wave
import numpy as np, soundfile as sf
from concurrent.futures import ProcessPoolExecutor
seed=int(sys.argv[1]); out=f"/w/audio/{sys.argv[2]}"; os.makedirs(out,exist_ok=True); R=random.Random(seed)
rows=[l.rstrip("\n").split("|") for l in open("/w/cat.txt")]
U="zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split();TE="_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
def w(n):
    if n<20:return U[n]
    if n<100:return TE[n//10]+(" "+U[n%10] if n%10 else "")
    if n%1000==0:return w(n//1000)+" thousand"
    return U[n//100]+" hundred"+(" "+w(n%100) if n%100 else "")
P=[];G={};M={}
for n,g,s,m in rows:
    a=re.match(r"^([A-Za-z]{4,12})(?: (?:TAB|CAP))? (\d+) ?MG(?: (?:TAB|CAP))?$",n,re.I)
    if a and int(a[2]) in (5,10,20,25,40,50,75,80,100,150,200,250,300,400,500,600,650,750,1000): P.append((a[1].lower(),int(a[2]),m,g))
    b=re.match(r"^([A-Za-z]{7,16})(?: (?:sodium|hydrochloride|citrate|trihydrate))?$",g,re.I); c=re.match(r"^(\d+) ?MG$",s,re.I)
    if b and c and 1<=int(c[1])<=1000: G.setdefault(b[1].lower(),set()).add(int(c[1])); 
    if b and c and m: M.setdefault((b[1].lower(),int(c[1])),set()).add(m)
P=[p for p in P if p[0] not in G]; gens=sorted(G)
hard=[g for g in gens if len(g)>=12]; mk=[k for k in M if any(len(x.split())<=2 for x in M[k])]
easy=[g for g in "paracetamol metformin atorvastatin amoxycillin azithromycin sildenafil tadalafil ivermectin pantoprazole prednisolone levofloxacin rosuvastatin telmisartan losartan omeprazole ibuprofen".split() if g in G]
S=[]
def add(cat,text,name,st,maker,qty,unit,kind): S.append(dict(cat=cat,text=text,name=name,strength=st,maker=maker,qty=qty,unit=unit,kind=kind))
def st(g): return R.choice(sorted(x for x in G[g] if x in range(1,1001)))
for _ in range(8): g=R.choice(easy);s=st(g);add("common",f"{g} {w(s)} milligrams",g,s,"",0,"","g")
for _ in range(8): g=R.choice(hard);s=st(g);add("difficult",f"{g} {w(s)} milligrams",g,s,"",0,"","g")
for p in R.sample(P,12): add("brand",f"{p[0]} {w(p[1])}",p[0],p[1],"",0,"","b")
for _ in range(6): g=R.choice(gens);s=st(g);add("generic",f"do you have {g} {w(s)}",g,s,"",0,"","g")
for k in R.sample(mk,8):
    m=R.choice(sorted(x for x in M[k] if len(x.split())<=2)); add("maker",f"I need {k[0]} {w(k[1])} milligrams from {m}",k[0],k[1],m,0,"","g")
for _ in range(8):
    g=R.choice(easy+gens[::7]);s=st(g);q=R.choice([2,3,5,10,20,30,50,100,500,1000,5000]);u=R.choice(["boxes","strips","tablets"]);add("quantity",f"{w(q)} {u} of {g} {w(s)} milligrams",g,s,"",q,u,"g")
for _ in range(8):
    p=R.choice(P);q=R.choice([2,3,5,10,20,50]);u=R.choice(["boxes","strips"]);t=R.choice(["Hi, I'd like to order {q} {u} of {n} {s} please","Good morning, we are looking for {n} {s}, {q} {u}","Could you send me a quote for {q} {u} of {n} {s}"]);add("enquiry",t.format(q=w(q),u=u,n=p[0],s=w(p[1])),p[0],p[1],"",q,u,"b")
FR=[]
for _ in range(10):
    g=R.choice(easy);s=st(g);q=R.choice([2,3,5,10,20]);fr={"paracetamol":"paracétamol"}.get(g,g+("e" if g.endswith("in") else ""));FR.append(dict(cat="french",text=f"je voudrais {q} boîtes de {fr} {s} milligrammes",name=g,strength=s,maker="",qty=q,unit="boxes",kind="g"))
V=dict(US=[("en_US-lessac-medium",None),("en_US-ryan-medium",None),("vctk","p301")],UK=[("vctk","p226"),("vctk","p225"),("vctk","p270")],AU=[("vctk","p374"),("vctk","p326")],CA=[("vctk","p302"),("vctk","p303"),("vctk","p316")],IN=[("vctk","p248"),("vctk","p251"),("vctk","p376")],INTL=[("l2","any")],FRaccent=[("fr_FR-siwis-medium",None),("fr_FR-tom-medium",None)])
VC={}
def voice(n):
    from piper import PiperVoice
    if n not in VC:
        real={"vctk":"en_GB-vctk-medium","l2":"en_US-l2arctic-medium"}.get(n,n); f=glob.glob(f"/w/models/piper/**/{real}.onnx",recursive=True)[0]
        VC[n]=(PiperVoice.load(f),json.load(open(f+".json")))
    return VC[n]
def speak(a):
    from piper import SynthesisConfig
    i,item,acc,(vn,sp),cond=a; v,cfg=voice(vn); sid=None; m=cfg.get("speaker_id_map") or {}
    if sp: ks=sorted(m); sid=m[sp] if sp in m else m[ks[i%len(ks)]]
    if sp and sp!="any" and sp not in m: return None
    au=np.concatenate([c.audio_float_array for c in v.synthesize(item["text"],SynthesisConfig(speaker_id=sid,length_scale=0.72 if cond=="fast" else 1.0))]); sr=v.config.sample_rate
    from scipy.signal import resample_poly
    au=resample_poly(au,16000,sr) if sr!=16000 else au
    au=np.concatenate([np.zeros(4000),au,np.zeros(6000)])
    if cond=="noise": # babble: other voices' tone, plus hum and hiss, 10 dB below the speaker
        r=np.random.default_rng(i); n=np.cumsum(r.normal(size=len(au))); n-=np.convolve(n,np.ones(400)/400,"same"); n=n/n.std()+.6*r.normal(size=len(au)); au=au+n/n.std()*au[np.abs(au)>.01].std()*10**(-10/20)
    f=f"{out}/{i:04d}.wav"; sf.write(f,(au/np.abs(au).max()*.9).astype("float32"),16000); return dict(item,id=i,accent=acc,cond=cond,file=f,sec=len(au)/16000)
if __name__=="__main__":
    J=[];i=0
    for n,item in enumerate(S):
        for acc,vs in V.items(): J.append((i,item,acc,vs[n%len(vs)],"clean"));i+=1
        for cond in ("noise","fast"):
            acc=R.choice(list(V));J.append((i,item,acc,V[acc][n%len(V[acc])],cond));i+=1
    for n,item in enumerate(FR): J.append((i,item,"FR-native",V["FRaccent"][n%2],"clean"));i+=1
    J.sort(key=lambda j:j[3][0])
    with ProcessPoolExecutor(7) as ex: res=[r for r in ex.map(speak,J,chunksize=20) if r]
    json.dump(sorted(res,key=lambda r:r["id"]),open(out+"/index.json","w")); 
    import collections; print(len(S),"sentences",len(res),"clips",round(sum(r["sec"] for r in res)/60,1),"min",collections.Counter(r["accent"] for r in res),collections.Counter(r["cond"] for r in res))
