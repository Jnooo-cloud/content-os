"""Inbox for Content OS: direct messages and comments of all connected accounts, through Zernio.

Message texts stay in memory. The only file, inbox-done.json, holds ids and times of what was marked as done.
Something is only sent by send(), which runs once per press of the Send button and never retries.
"""
import json, re, threading, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

FRESH = 90                  # seconds a loaded list is reused
COMMENT_DAYS = 60           # comments on posts of the last 60 days
FREE, HUMAN = timedelta(hours=24), timedelta(days=7)    # Meta: free replies, then only ones typed by a person
MAX_DM, MAX_COMMENT = 1000, 2000


class Refused(Exception):
    """A reply that was not sent, with a sentence for the user."""


def when(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def https(u):
    return u if isinstance(u, str) and u.startswith("https://") else None


def quote(s):
    return urllib.parse.quote(s, safe="")


class Inbox:
    def __init__(self, get, key, api, done_file):
        self.get, self.key, self.api, self.done_file = get, key, api, done_file
        self.lists = {"dms": ([], 0), "comments": ([], 0)}
        self.locks = {k: threading.Lock() for k in self.lists}
        self.threads = {}               # (post, comment count) -> comments
        self.write = threading.Lock()
        self.done = json.loads(done_file.read_text()) if done_file.exists() else {}

    # Reading
    def items(self, kind, fresh=False):
        with self.locks[kind]:
            rows, at = self.lists[kind]
            if fresh or time.time() - at > FRESH:
                rows = self.load_dms() if kind == "dms" else self.load_comments(fresh)
                self.lists[kind] = (rows, time.time())
        return [{**r, "new": r["open"] and r["time"] > self.done.get(r["id"], "")} for r in rows]

    def find(self, kind, id_):
        return next((r for r in self.items(kind) if r["id"] == id_), None)

    def load_dms(self):
        rows, cursor = [], None
        for _ in range(10):
            d = self.get("inbox/conversations", limit=100, **({"cursor": cursor} if cursor else {}))
            rows += d["data"]
            cursor = (d.get("pagination") or {}).get("nextCursor")
            if not cursor:
                break
        out = {}
        for c in rows:
            prof = c.get("instagramProfile") or {}
            out[c["id"]] = {"id": c["id"], "account": c["accountId"], "as": c.get("accountUsername"), "platform": c["platform"],
                            "name": c.get("participantName") or c.get("participantUsername") or "Unknown person", "user": c.get("participantUsername"),
                            "text": c.get("lastMessage") or "", "time": self.stamp(c.get("updatedTime") or c["updatedAt"]), "open": (c.get("unreadCount") or 0) > 0,
                            "unread": c.get("unreadCount") or 0, "url": https(c.get("url")), "followers": prof.get("followerCount"), "follows": prof.get("isFollower")}
        return sorted(out.values(), key=lambda r: r["time"], reverse=True)

    @staticmethod
    def stamp(s):
        return when(s).astimezone(timezone.utc).isoformat(timespec="seconds")

    def load_comments(self, fresh):
        since = (datetime.now(timezone.utc) - timedelta(days=COMMENT_DAYS)).isoformat(timespec="seconds")
        posts, cursor = {}, None
        for _ in range(6):
            d = self.get("inbox/comments", limit=50, since=since, **({"cursor": cursor} if cursor else {}))
            posts.update({p["id"]: p for p in d["data"] if p.get("commentCount") and not p.get("isAd")})
            cursor = (d.get("pagination") or {}).get("nextCursor")
            if not cursor:
                break

        def thread(p):
            k = (p["id"], p["commentCount"])
            if fresh or k not in self.threads:
                try:
                    self.threads[k] = self.get("inbox/comments/" + quote(p["id"]), accountId=p["accountId"], limit=100)["comments"]
                except Exception as e:
                    print("inbox: comments failed:", p["platform"], type(e).__name__, flush=True)
                    return []
            return [self.comment(p, c) for c in self.threads[k] if not (c.get("from") or {}).get("isOwner")]

        with ThreadPoolExecutor(4) as ex:
            rows = {r["id"]: r for part in ex.map(thread, posts.values()) for r in part}
        return sorted(rows.values(), key=lambda r: r["time"], reverse=True)

    def comment(self, p, c):
        line = lambda q: {"id": q["id"], "me": bool((q.get("from") or {}).get("isOwner")), "text": q.get("message") or "", "time": self.stamp(q["createdTime"]),
                          "name": (q.get("from") or {}).get("name") or (q.get("from") or {}).get("username") or "Unknown person"}
        talk = [line(c)] + sorted((line(r) for r in c.get("replies") or []), key=lambda r: r["time"])
        title = next((l.strip() for l in (p.get("content") or "").splitlines() if l.strip()), "Untitled")
        return {"id": c["id"], "post": p["id"], "account": p["accountId"], "as": p.get("accountUsername"), "platform": p["platform"], "name": talk[0]["name"],
                "user": (c.get("from") or {}).get("username"), "text": talk[0]["text"], "time": talk[-1]["time"], "open": not talk[-1]["me"], "title": title[:160],
                "url": https(c.get("url")) or https(p.get("permalink")), "talk": talk, "canReply": c.get("canReply") is not False}

    def messages(self, id_):
        c = self.find("dms", id_)
        if not c:
            return None
        d = self.get("inbox/conversations/" + quote(id_) + "/messages", accountId=c["account"], limit=60, sortOrder="desc")
        rows = [{"id": m["id"], "me": m["direction"] == "outgoing", "text": m.get("message") or "", "time": self.stamp(m["createdAt"]), "deleted": bool(m.get("isDeleted")),
                 "failed": m.get("deliveryStatus") == "failed", "story": "mention" if m.get("isStoryMention") else "reply" if m.get("storyReply") else None,
                 "files": [{"type": a.get("originalType") or a.get("type"), "url": https(a.get("url")),
                            "text": str((a.get("payload") or {}).get("title") or "")[:600] if isinstance(a.get("payload"), dict) else ""} for a in m.get("attachments") or []]}
                for m in d["messages"]]
        rows.sort(key=lambda m: m["time"])
        last = max((m["time"] for m in rows if not m["me"]), default=None)
        return {"messages": rows, "more": bool((d.get("pagination") or {}).get("hasMore")),
                "free": (when(last) + FREE).isoformat() if last else None, "until": (when(last) + HUMAN).isoformat() if last else None}

    # Local notes
    def mark(self, ids, done=True):
        with self.write:
            now = datetime.now(timezone.utc).isoformat(timespec="seconds")
            for i in ids:
                if done:
                    self.done[i] = now
                else:
                    self.done.pop(i, None)
            tmp = self.done_file.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.done))
            tmp.replace(self.done_file)

    # Sending
    def send(self, kind, id_, text, once):
        text = text.strip()
        item = self.find(kind, id_) if kind in self.lists else None
        if not item:
            raise Refused("This conversation is no longer in the list. Sync and try again.")
        if not text or len(text) > (MAX_DM if kind == "dms" else MAX_COMMENT):
            raise Refused("The message is empty or too long.")
        if not re.fullmatch(r"[\w-]{16,64}", once):
            raise Refused("The message could not be prepared. Reload and try again.")
        body = {"accountId": item["account"], "message": text}
        if kind == "dms":
            t, now = self.messages(id_), datetime.now(timezone.utc)
            if not t["until"] or now > when(t["until"]):
                raise Refused("The time for replies is over. You can still answer in the app itself.")
            if now > when(t["free"]):
                body.update(messagingType="MESSAGE_TAG", messageTag="HUMAN_AGENT")
            path = f"inbox/conversations/{quote(id_)}/messages"
        else:
            if not item["canReply"]:
                raise Refused("This comment does not allow replies.")
            path, body["commentId"] = "inbox/comments/" + quote(item["post"]), id_
        self.post(path, body, once)
        self.threads.clear()
        self.lists[kind] = (self.lists[kind][0], 0)
        self.mark([id_])

    def post(self, path, body, once):
        """One attempt only. The key makes a second press with the same text harmless."""
        req = urllib.request.Request(self.api + path, json.dumps(body).encode(), method="POST", headers={
            "Authorization": "Bearer " + self.key(), "Content-Type": "application/json", "User-Agent": "content-os/1", "Idempotency-Key": once})
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                r.read()
        except urllib.error.HTTPError as e:
            try:
                d = json.loads(e.read())
                why = d.get("error") if isinstance(d.get("error"), str) else (d.get("error") or {}).get("message") or d.get("message") or ""
            except Exception:
                why = ""
            if e.code >= 500 or e.code == 409:
                raise Refused("It is unclear whether this went out. Check in the app before you send it again.")
            raise Refused(f"Not sent. {why[:300]}" if why else f"Not sent, the platform refused it (error {e.code}).")
        except OSError:
            raise Refused("No answer, so it is unclear whether this went out. Check in the app before you send it again.")
