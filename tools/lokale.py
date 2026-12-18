# Holt ALLE Lokale in Wien aus OpenStreetMap und speichert sie kompakt für die App
import json, urllib.request, urllib.parse, time, sys
Q = """[out:json][timeout:180];
area["boundary"="administrative"]["admin_level"="4"]["name"="Wien"]->.w;
(nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|ice_cream|biergarten|cinema|nightclub|public_bath)$"](area.w);
 nwr["leisure"~"^(water_park|swimming_area)$"](area.w);
 nwr["leisure"="sports_centre"]["sport"~"swimming"](area.w);
 nwr["leisure"="swimming_pool"]["access"!~"^(private|customers|no)$"]["name"](area.w);
 nwr["shop"~"^(bakery|pastry|confectionery)$"]["cafe"~"yes"](area.w););
out center tags;"""
EPS = ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter","https://overpass.private.coffee/api/interpreter"]
# IPv4 bevorzugen (GitHub-Runner haben oft kein IPv6)
import socket
_g=socket.getaddrinfo
socket.getaddrinfo=lambda *a,**k:[x for x in _g(*a,**k) if x[0]==socket.AF_INET] or _g(*a,**k)
CAT = {"restaurant":"Restaurant","cafe":"Café","bar":"Bar","pub":"Bar","biergarten":"Bar","nightclub":"Club","fast_food":"Imbiss","ice_cream":"Eis","cinema":"Kino","public_bath":"Bad"}
data = None
for ep in EPS * 3:
    try:
        req = urllib.request.Request(ep, data=urllib.parse.urlencode({"data": Q}).encode(), headers={"User-Agent": "riebal-tatjana-app/1.0"})
        raw = urllib.request.urlopen(req, timeout=240).read()
        try: data = json.loads(raw); break
        except Exception: print("Keine JSON-Antwort", ep, raw[:300], file=sys.stderr); time.sleep(30)
    except Exception as e:
        print("Fehler", ep, e, file=sys.stderr); time.sleep(20)
if not data: sys.exit(1)
import os; os.makedirs("data", exist_ok=True)
out, seen = [], set()
for el in data["elements"]:
    t = el.get("tags", {}); n = (t.get("name") or "").strip()
    if not n: continue
    lat = el.get("lat") or el.get("center", {}).get("lat"); lon = el.get("lon") or el.get("center", {}).get("lon")
    if lat is None: continue
    c = CAT.get(t.get("amenity")) or ("Bad" if t.get("leisure") in ("water_park","swimming_area","sports_centre","swimming_pool") else "Café")
    st = (t.get("addr:street", "") + " " + t.get("addr:housenumber", "")).strip()
    plz = t.get("addr:postcode", "")
    k = (n.lower(), round(lat, 3), round(lon, 3))
    if k in seen: continue
    seen.add(k)
    cu = (t.get("cuisine") or "").replace("_", " ").replace(";", ", ")[:40]
    oh = (t.get("opening_hours") or "")[:120]
    web = (t.get("website") or t.get("contact:website") or t.get("url") or "")[:120]
    tel = (t.get("phone") or t.get("contact:phone") or "")[:30]
    rs = (t.get("reservation") or "")[:12]
    em = (t.get("email") or t.get("contact:email") or "").split(";")[0].strip()[:80]
    out.append([n[:70], c, plz, st[:60], round(lat, 5), round(lon, 5), cu, oh, web, tel, rs, em])
out.sort(key=lambda x: x[0].lower())
json.dump({"t": int(time.time()), "n": len(out), "p": out}, open("data/wien-lokale.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("Lokale:", len(out))
