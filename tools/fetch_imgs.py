import json,os,io,time,urllib.request,urllib.parse,re,html
from PIL import Image
UA={"User-Agent":"RiebalTatjanaApp/1.0 (github.com/mohamedattalla2001-star; private couple app)"}
def get(u):
    for i in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=40).read()
        except Exception as e:
            time.sleep(10+i*15)
    raise Exception("fail "+u)
alltitles=json.load(open("tools/titles.json"))
titles=[t for t in alltitles if not t.startswith("search:")]
searches=[t for t in alltitles if t.startswith("search:")]
os.makedirs("img/f",exist_ok=True)
old=json.load(open("img/f/map.json")) if os.path.exists("img/f/map.json") else {}
res={}
DONE={k for k,v in old.items() if os.path.exists(v["f"])}
titles=[t for t in titles if t not in DONE]
searches=[t for t in searches if t not in DONE]
print("todo",len(titles)+len(searches),flush=True)
for i in range(0,len(titles),40):
    ch=titles[i:i+40]
    j=json.loads(get("https://en.wikipedia.org/w/api.php?"+urllib.parse.urlencode({"action":"query","prop":"pageimages","piprop":"thumbnail|name","pithumbsize":"500","redirects":"1","format":"json","titles":"|".join(ch)})))
    q=j["query"];norm={}
    for n in q.get("normalized",[])+q.get("redirects",[]):norm[n["from"]]=n["to"]
    pg={p["title"]:p for p in q["pages"].values()}
    for t in ch:
        k=t
        for _ in range(3):
            if k in norm:k=norm[k]
        p=pg.get(k,{})
        if "thumbnail" in p:res[t]={"src":p["thumbnail"]["source"],"file":p.get("pageimage","")}
    time.sleep(1)
used=set(v["file"] for v in res.values())
for t in searches:
    try:
        j=json.loads(get("https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode({"action":"query","generator":"search","gsrsearch":t[7:]+" filetype:bitmap","gsrnamespace":"6","gsrlimit":"12","prop":"imageinfo","iiprop":"url|mime|size","iiurlwidth":"500","format":"json"})))
        pages=sorted(j.get("query",{}).get("pages",{}).values(),key=lambda p:p.get("index",99))
        for p in pages:
            ii=p.get("imageinfo",[{}])[0];fname=p["title"][5:]
            if ii.get("mime") in ("image/jpeg","image/png") and ii.get("width",0)>=400 and fname not in used:
                res[t]={"src":ii.get("thumburl") or ii["url"],"file":fname};used.add(fname);break
        time.sleep(12)
    except Exception as e: print("SERR",t,e)
out=dict(old)
for n,(t,v) in enumerate(sorted(res.items())):
    slug=re.sub(r"[^a-z0-9]+","-",t.lower().replace("search:","s-")).strip("-")[:60]
    fn="img/f/"+slug+".jpg"
    meta={"file":v["file"]}
    try:
        if not (t in old and os.path.exists(fn)):
            im=Image.open(io.BytesIO(get(v["src"]))).convert("RGB");im.thumbnail((560,560));im.save(fn,"JPEG",quality=80)
            time.sleep(1.5)
        out[t]=dict(meta,f=fn)
        if v["file"]:
            time.sleep(1.5)
            m=json.loads(get("https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode({"action":"query","titles":"File:"+v["file"],"prop":"imageinfo","iiprop":"extmetadata","format":"json"})))
            ii=list(m["query"]["pages"].values())[0].get("imageinfo",[{}])[0].get("extmetadata",{})
            a=re.sub("<[^>]+>","",html.unescape(ii.get("Artist",{}).get("value","")))[:80].strip()
            meta.update(artist=a,lic=ii.get("LicenseShortName",{}).get("value",""))
        out[t]=dict(meta,f=fn)
    except Exception as e:
        print("ERR",t,e)
json.dump(out,open("img/f/map.json","w"),ensure_ascii=False,indent=0)
print(len(titles),"titles",len(out),"images")
# retry 1797497085
