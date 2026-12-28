#!/usr/bin/env python3
"""Content OS: local dashboard over Zernio, standard library only. Everything here only reads.
The one exception is a reply from the inbox, sent when the user presses Send (inbox.py).

Start with `python3 server.py`, or `python3 server.py --demo` for made-up numbers without an account.
Listens on 127.0.0.1 only. The Zernio key is read from the macOS Keychain (item zernio-api-key)
and never reaches the browser or a file.
"""
import json, os, re, statistics, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from inbox import Inbox, Refused

HERE = Path(__file__).resolve().parent
DEMO = "--demo" in sys.argv[1:]
WEB = HERE / "web"
CACHE = Path(tempfile.mkdtemp(prefix="content-os-demo-") if DEMO else os.environ.get("CONTENT_OS_CACHE") or HERE / "cache")
THUMBS, TRIALS, SNAP, INSIGHTS = CACHE / "thumbs", CACHE / "trials.json", CACHE / "data.json", CACHE / "insights.json"
RETENTION = CACHE / "retention.json"
PORT = int(os.environ.get("CONTENT_OS_PORT", "4848"))
API, API2 = "https://zernio.com/api/v1/", "https://api.zernio.com/v2/"
PLATFORMS = ("instagram", "tiktok", "youtube", "linkedin")
MAX_AGE = 15 * 60          # seconds before a page load pulls fresh numbers
DAYS = 182                 # daily series: 90 days plus the 90 before
BASELINE_DAYS, BASELINE_MIN, BASELINE_SOLID = 90, 3, 5
YOUNG_DAYS = 3             # younger videos still collect views
LONG_SECONDS = 180         # YouTube: longer than a Short
METRICS = ("views", "likes", "comments", "shares", "saves")


class Setup(Exception):
    """No usable Zernio key yet. The page then shows how to add one."""


def reach_field(pf, m):
    """LinkedIn counts impressions for every post, and views only for videos."""
    return "impressions" if pf == "linkedin" and m == "views" else m

_key = None
_lock = threading.Lock()
_mem = {"data": None, "at": 0}
_timelines, _yt_curves = {}, {}
_insight_run = threading.Lock()


def key():
    global _key
    if not _key:
        _key = subprocess.run(["security", "find-generic-password", "-s", "zernio-api-key", "-w"],
                              capture_output=True, text=True).stdout.strip()
        if not _key:
            raise Setup("missing")
    return _key


def zernio(path, base=API, **params):
    global _key
    if DEMO:
        return demo.answer(path, **params)
    url = base + path + ("?" + urllib.parse.urlencode(params) if params else "")
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"Authorization": "Bearer " + key(), "User-Agent": "content-os/1"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 401:
                _key = None             # read it again next time, it may have been replaced
                raise Setup("refused")
            if e.code not in (429, 500, 502, 503) or attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def write_json(path, obj):
    CACHE.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False))
    tmp.replace(path)


def when(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def load_posts():
    start = (datetime.now(timezone.utc) - timedelta(days=364)).date().isoformat()
    out, page = [], 1
    while True:
        d = zernio("analytics", limit=100, page=page, fromDate=start, view="summary")
        out += d["posts"]
        if page >= d["pagination"]["pages"]:
            return out, d["overview"].get("lastSync")
        page += 1


def load_trials(posts):
    """Which Instagram reels were launched as trials. Never changes after posting, so cached for good."""
    known = json.loads(TRIALS.read_text()) if TRIALS.exists() else {}
    todo = {p["latePostId"] for p in posts if p["platform"] == "instagram" and p.get("latePostId")} - set(known)

    def look(pid):
        try:
            d = zernio("posts/" + pid)
        except urllib.error.HTTPError as e:
            return pid, False if e.code == 404 else None
        except OSError:
            return pid, None
        entries = d.get("post", d).get("platforms", [])
        return pid, any((x.get("platformSpecificData") or {}).get("trialParams") for x in entries if x.get("platform") == "instagram")

    if todo:
        with ThreadPoolExecutor(6) as ex:
            known.update({k: v for k, v in ex.map(look, todo) if v is not None})
        write_json(TRIALS, known)
    return known


def load_retention(account):
    """TikTok's share of people still watching at each second. TikTok only fills it while a post is
    active, so every curve is kept once seen."""
    kept = read_json(RETENTION, {})
    start, cursor = (datetime.now(timezone.utc) - timedelta(days=364)).date().isoformat(), None
    while True:
        d = zernio("metrics/posts", base=API2, accountId=account, fromDate=start, include="retentionCurve", limit=100, **({"cursor": cursor} if cursor else {}))
        for r in d["data"]:
            curve = sorted((int(k), v) for k, v in ((r.get("breakdowns") or {}).get("retentionCurve") or {}).items())
            if len(curve) > 3 and any(v for _, v in curve[1:]):
                m = r["metrics"]
                kept[r["externalPostId"] or r["postId"]] = {"curve": curve, "watch": (m.get("averageWatchTime") or 0) / 1000 or None}
        cursor = d["pagination"].get("nextCursor")
        if not cursor:
            write_json(RETENTION, kept)
            return kept


def shape(p, trials):
    a = p["analytics"]
    pf, secs = p["platform"], a.get("videoDurationSeconds") or None
    trial = pf == "instagram" and bool(trials.get(p.get("latePostId")))
    shared = p.get("isSharedToFeed")
    status = None
    if trial:
        status = "trial" if shared is False else "graduated" if shared is True else None
    video = p.get("mediaType") == "video"
    kind = "post" if pf == "linkedin" else "trial" if status == "trial" else "carousel" if not video else \
        "long" if pf == "youtube" and (secs or 0) > LONG_SECONDS else "video"
    lines = [l.strip() for l in (p.get("content") or "").splitlines() if l.strip()]
    title = re.sub(r"\s*#\w+", "", lines[0]).strip() if lines else ""
    views = a.get(reach_field(pf, "views")) or 0
    acts = (a.get("likes") or 0) + (a.get("comments") or 0)      # same definition as Sandcastles
    url = p.get("platformPostUrl") or ""
    return {
        "id": p["_id"], "group": p.get("latePostId"), "platform": pf,
        "account": p["platforms"][0]["accountId"], "title": title or ("Imported post, LinkedIn does not share its text" if pf == "linkedin" else "Untitled"),
        "caption": p.get("content") or "", "published": p["publishedAt"],
        "url": url.split("?utm_")[0] if url.startswith("https://") else None,
        "kind": kind, "trial": status, "seconds": secs, "_thumb": p.get("thumbnailUrl"),
        "unavailable": p["platforms"][0].get("syncStatus") == "unavailable",
        **{m: a.get(reach_field(pf, m)) or 0 for m in METRICS},
        # YouTube reports no shares or saves here; watch time and skip rate only exist where the platform reports them.
        **({"shares": None, "saves": None} if pf == "youtube" else {}),
        "watch": (a.get("igReelsAvgWatchTime") or 0) / 1000 or None,
        "skip": (a.get("reelsSkipRate") or None) if pf == "instagram" else None,
        "engagement": round(acts / views * 100, 2) if views else None,
        "updated": a.get("lastUpdated"),
    }


def score(posts, now):
    """Sandcastles' formula: views / median views of the channel's posts from the 90 days before.
    Two deliberate differences: only posts of the same kind are compared (trial reels would drag
    the median down), and posts still collecting views are never used as a baseline."""
    seen = {}
    for p in sorted(posts, key=lambda p: p["published"]):
        prior = seen.setdefault((p["account"], p["kind"]), [])
        young = now - when(p["published"]) < timedelta(days=YOUNG_DAYS)
        since = when(p["published"]) - timedelta(days=BASELINE_DAYS)
        window = [v for at, v in prior if at >= since]
        base = statistics.median(window) if len(window) >= BASELINE_MIN else 0
        p["young"], p["baseline"] = young, round(base) or None
        p["baselineN"], p["thin"] = len(window), len(window) < BASELINE_SOLID
        p["outlier"] = round(p["views"] / base, 2) if base else None
        if not young and not p["unavailable"]:
            prior.append((when(p["published"]), p["views"]))


def load_linkedin(account, start, end):
    """Daily totals across all posts of the member, also the ones not published through Zernio."""
    d = zernio("metrics/insights", base=API2, accountId=account, metrics="impressions,reactions,comments,shares,saves",
               granularity="day", fromDate=start, toDate=end)
    names = {"views": "impressions", "likes": "reactions"}
    return {r["date"]: {m: r["metrics"].get(names.get(m, m)) or 0 for m in METRICS} for r in d["data"] if r["date"]}


def build():
    now = datetime.now(timezone.utc)
    start = (now - timedelta(days=DAYS)).date().isoformat()
    with ThreadPoolExecutor(3) as ex:
        f_posts = ex.submit(load_posts)
        f_day = ex.submit(zernio, "analytics/daily-metrics", attribution="received", fromDate=start)
        f_fol = ex.submit(zernio, "accounts/follower-stats", granularity="daily")
        (raw, last_sync), day, fol = f_posts.result(), f_day.result(), f_fol.result()
    raw = [p for p in raw if p["platform"] in PLATFORMS and not p.get("isAd")]
    trials = load_trials(raw)
    posts = [shape(p, trials) for p in raw]
    score(posts, now)
    posts.sort(key=lambda p: p["published"], reverse=True)
    active = {p["account"] for p in posts}
    for account in {p["account"] for p in posts if p["platform"] == "tiktok"}:
        try:
            kept = load_retention(account)
            for p in posts:
                p["watch"] = p["watch"] or (kept.get(p["id"]) or {}).get("watch")
        except Exception as e:          # extra data, never worth failing the sync for
            print("retention failed:", type(e).__name__, e, flush=True)
    accounts = [{"id": a["_id"], "platform": a["platform"], "username": a["username"],
                 "followers": a.get("currentFollowers") or 0,
                 "history": [[h["date"], h["followers"]] for h in fol["stats"].get(a["_id"], [])]}
                for a in fol["accounts"] if a["platform"] in PLATFORMS and (a["_id"] in active or a["platform"] == "linkedin")]
    for a in accounts:
        a["since"] = a["history"][0][0] if a["history"] else now.date().isoformat()
    accounts.sort(key=lambda a: PLATFORMS.index(a["platform"]))
    # Around the day a channel is connected, Zernio books its whole backlog as if it came in that day.
    # Only days after that are real daily numbers.
    since = {pf: min((a["since"] for a in accounts if a["platform"] == pf), default="9999") for pf in PLATFORMS}
    daily = [{"date": d["date"], **{pf: {m: ((d["platformMetrics"].get(pf) or {}).get(reach_field(pf, m)) or 0) if d["date"] > since[pf] else 0
                                         for m in METRICS} for pf in PLATFORMS}} for d in day["dailyData"]]
    for a in accounts:
        if a["platform"] == "linkedin":
            try:
                own = load_linkedin(a["id"], start, now.date().isoformat())
            except Exception as e:      # then Zernio's own daily numbers stay
                print("linkedin totals failed:", type(e).__name__, e, flush=True)
                continue
            if own:
                a["since"], by_date = min(own), {d["date"]: d for d in daily}
                for date, numbers in own.items():
                    if date not in by_date:
                        daily.append({"date": date, **{pf: dict.fromkeys(METRICS, 0) for pf in PLATFORMS}})
                        by_date[date] = daily[-1]
                    by_date[date]["linkedin"] = numbers
    return {"fetched": now.isoformat(), "lastSync": last_sync, "today": now.date().isoformat(),
            "accounts": accounts, "posts": posts, "daily": sorted(daily, key=lambda d: d["date"])}


def data(fresh=False):
    with _lock:
        if not _mem["data"] and SNAP.exists():
            _mem.update(data=json.loads(SNAP.read_text()), at=SNAP.stat().st_mtime)
        if fresh or not _mem["data"] or time.time() - _mem["at"] > MAX_AGE:
            try:
                _mem.update(data=build(), at=time.time())
                _timelines.clear()
                _yt_curves.clear()
                write_json(SNAP, _mem["data"])
                study(_mem["data"]["posts"])
            except Setup:
                raise
            except Exception as e:
                print("sync failed:", type(e).__name__, e, flush=True)
                if not _mem["data"]:
                    raise
                return {**_mem["data"], "stale": "Zernio did not answer. These are the last saved numbers."}
        return _mem["data"]


def study(posts):
    """New videos get transcribed and sorted in the background, see insights.py."""
    if DEMO or not read_json(HERE / "config.json", {}).get("insights") or os.environ.get("CONTENT_OS_NO_STUDY") or not _insight_run.acquire(blocking=False):
        return

    def work():
        try:
            import insights
            insights.catch_up(posts, log=lambda *a: print("insights:", *a, flush=True))
        except Exception as e:
            print("insights failed:", type(e).__name__, e, flush=True)
        finally:
            _insight_run.release()

    threading.Thread(target=work, daemon=True).start()


def read_json(path, default):
    return json.loads(path.read_text()) if path.exists() else default


def public(d):
    known = read_json(INSIGHTS, {})
    posts = []
    for p in d["posts"]:
        e = known.get(p["group"] or p["id"], {})
        posts.append({**{k: v for k, v in p.items() if k != "_thumb"}, "thumb": bool(p["_thumb"]), "video": e.get("same") or p["group"] or p["id"],
                      "seconds": p["seconds"] or e.get("seconds"), "insight": e.get("tags"), "heard": bool(e.get("transcript"))})
    return {**d, "posts": posts, "taxonomy": read_json(HERE / "taxonomy.json", {}), "studying": _insight_run.locked(), "insightsOn": DEMO or bool(read_json(HERE / "config.json", {}).get("insights")), "demo": DEMO}


def find(pid):
    return next((p for p in data()["posts"] if p["id"] == pid), None)


def timeline(pid):
    if pid not in _timelines:
        p = find(pid)
        d = zernio("analytics/post-timeline", postId=pid, fromDate=p["published"])
        _timelines[pid] = [[r["date"], r.get(reach_field(p["platform"], "views")) or 0] for r in d.get("timeline", []) if r["platform"] == p["platform"]]
    return _timelines[pid]


def race(account):
    """The channel's 8 newest videos, each at the same age: the last full day the newest one has behind it."""
    list_ = [p for p in data()["posts"] if p["account"] == account and p["kind"] in ("video", "trial", "post") and not p["unavailable"]]
    list_ = [p for p in list_ if p["kind"] == list_[0]["kind"]][:8] if list_ else []      # trial reels only against trial reels
    if len(list_) < 3:
        return None
    today = datetime.now(timezone.utc).date()
    age = max(0, (today - when(list_[0]["published"]).date()).days - 1)
    with ThreadPoolExecutor(4) as ex:
        curves = list(ex.map(lambda p: timeline(p["id"]), list_))
    rows = []
    for p, c in zip(list_, curves):
        cut = (when(p["published"]).date() + timedelta(days=age)).isoformat()
        seen = [v for d, v in c if d <= cut]
        if seen:
            rows.append({"id": p["id"], "views": seen[-1]})
    return {"age": age, "kind": list_[0]["kind"], "rows": rows}


def thumb(p):
    """Instagram and TikTok image links expire, so each picture is stored once."""
    if DEMO:
        return demo.picture(p["id"])
    f = THUMBS / p["id"]
    if not f.exists():
        if not (p["_thumb"] or "").startswith("https://"):
            return None
        req = urllib.request.Request(p["_thumb"], headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            body = r.read(8_000_000)
            if not r.headers.get("Content-Type", "").startswith("image/"):
                return None
        THUMBS.mkdir(parents=True, exist_ok=True)
        tmp = f.with_name(f"{f.name}.{threading.get_ident()}.tmp")
        tmp.write_bytes(body)
        tmp.replace(f)
    return f.read_bytes()


def image_type(b):
    return "image/svg+xml" if b[:4] == b"<svg" else "image/png" if b[:4] == b"\x89PNG" else "image/webp" if b[8:12] == b"WEBP" else "image/jpeg"


def retention(p):
    """Drop-off curves of this video. Instagram has none, so its cross-posts on TikTok and YouTube stand in."""
    known, out = read_json(INSIGHTS, {}), []
    video = lambda q: known.get(q["group"] or q["id"], {}).get("same") or q["group"] or q["id"]
    kept = read_json(RETENTION, {})
    for q in [p] + [q for q in data()["posts"] if q["id"] != p["id"] and video(q) == video(p)]:
        points = []
        if q["platform"] == "tiktok":
            points = (kept.get(q["id"]) or {}).get("curve") or []
        elif q["platform"] == "youtube" and q["kind"] == "video" and q["url"]:
            if q["id"] not in _yt_curves:
                vid = re.search(r"(?:v=|shorts/|youtu\.be/)([\w-]{11})", q["url"])
                try:
                    d = zernio("analytics/youtube/video-retention", accountId=q["account"], videoId=vid[1]) if vid else {}
                except urllib.error.HTTPError:
                    d = {}
                _yt_curves[q["id"]] = [[round(r["elapsedVideoTimeRatio"] * (d.get("durationSeconds") or 0), 1), r["audienceWatchRatio"]] for r in d.get("retentionCurve") or []]
            points = _yt_curves[q["id"]]
        if len(points) > 3 and not any(o["platform"] == q["platform"] for o in out):
            out.append({"platform": q["platform"], "views": q["views"], "own": q is p, "points": points})
    return out


def transcript(p):
    known = read_json(INSIGHTS, {})
    e = known.get(p["group"] or p["id"], {})
    return known.get(e.get("same"), e).get("transcript") or []


STATIC = {"/favicon.svg": ("favicon.svg", "image/svg+xml"), "/": ("index.html", "text/html; charset=utf-8"), "/app.js": ("app.js", "text/javascript; charset=utf-8"),
          "/inbox.js": ("inbox.js", "text/javascript; charset=utf-8"), "/style.css": ("style.css", "text/css; charset=utf-8"), "/fonts/geist.woff2": ("fonts/geist.woff2", "font/woff2")}
HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
INBOX = Inbox(lambda *a, **k: zernio(*a, **k), key, API, CACHE / "inbox-done.json")
if DEMO:
    import demo
    demo.prepare(write_json, INSIGHTS)
    INBOX.post = demo.refuse


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json", cache="no-store"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in {"Content-Type": ctype, "Content-Length": str(len(body)), "Cache-Control": cache,
                     "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin",
                     "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get("Host") not in HOSTS:      # blocks other websites from reading this server
            return self.send(403, {"error": "forbidden"})
        u = urllib.parse.urlparse(self.path)
        try:
            if u.path in STATIC:
                name, ctype = STATIC[u.path]
                return self.send(200, (WEB / name).read_bytes(), ctype)
            if u.path == "/api/data":
                return self.send(200, public(data("fresh=1" in u.query)))
            q = dict(urllib.parse.parse_qsl(u.query))
            if u.path in ("/api/inbox/dms", "/api/inbox/comments"):
                return self.send(200, INBOX.items(u.path.rsplit("/", 1)[1], "fresh" in q))
            if u.path == "/api/inbox/messages":
                t = INBOX.messages(q.get("id", ""))
                return self.send(200, t) if t else self.send(404, {"error": "not found"})
            m = re.fullmatch(r"/(thumb|api/timeline|api/transcript|api/retention|api/race)/([0-9a-f]{24})", u.path)
            if m and m[1] == "api/race":
                return self.send(200, race(m[2]))
            p = find(m[2]) if m else None
            if not p:
                return self.send(404, {"error": "not found"})
            if m[1] == "thumb":
                b = thumb(p)
                return self.send(200, b, image_type(b), "max-age=86400") if b else self.send(404, {"error": "no image"})
            return self.send(200, {"api/transcript": transcript, "api/retention": retention}.get(m[1], lambda q: timeline(q["id"]))(p))
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Setup as e:
            self.send(428, {"setup": str(e)})
        except Exception as e:
            print(u.path, type(e).__name__, e, flush=True)
            self.send(502, {"error": "Could not load this from Zernio."})

    def do_POST(self):
        """Only the app's own page may write: other websites cannot set this origin and header."""
        host = self.headers.get("Host")
        size = self.headers.get("Content-Length") or ""
        self.close_connection = True
        if host not in HOSTS or self.headers.get("Origin") != f"http://{host}" or self.headers.get("X-Content-OS") != "1" \
                or self.headers.get("Content-Type") != "application/json" or not size.isdigit() or int(size) > 200_000:
            return self.send(403, {"error": "forbidden"})
        try:
            b = json.loads(self.rfile.read(int(size)))
            if self.path == "/api/inbox/done":
                INBOX.mark([str(i) for i in b["ids"]], bool(b["done"]))
            elif self.path == "/api/inbox/send":
                INBOX.send(str(b["kind"]), str(b["id"]), str(b["text"]), str(b["once"]))
            else:
                return self.send(404, {"error": "not found"})
            return self.send(200, {"ok": True})
        except Refused as e:
            return self.send(409, {"error": str(e)})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            print(self.path, type(e).__name__, flush=True)
            self.send(502, {"error": "Something went wrong before sending. Nothing went out."})


def follow_parent():
    """Started by the app: end when the app is gone, even after a crash or force quit."""
    parent = os.getppid()
    while os.getppid() == parent:
        time.sleep(2)
    os._exit(0)


if __name__ == "__main__":
    if os.environ.get("CONTENT_OS_WITH_PARENT"):
        threading.Thread(target=follow_parent, daemon=True).start()
    print(f"Content OS: http://127.0.0.1:{PORT}/", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
