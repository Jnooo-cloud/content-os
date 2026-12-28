"""Made-up data for `python3 server.py --demo`. Answers like Zernio does, so the whole app runs on it.
No network, no key, nothing is saved outside a temporary folder. Every person and number here is invented."""
import random
from datetime import datetime, timedelta, timezone

from inbox import Refused

NOW = datetime.now(timezone.utc).replace(microsecond=0)
R = random.Random(7)
ACCOUNTS = {"instagram": ("a" * 24, 18420, 1.0), "tiktok": ("b" * 24, 9310, .8), "youtube": ("c" * 24, 2740, .45), "linkedin": ("d" * 24, 1980, .3)}
# topic, format, hook type, layout, ending, strength, hook, fill-in-the-blank version
IDEAS = [
    ("tools", "a_vs_b", "comparison", "split", "question", 3.4, "This grinder costs 40 dollars. This one costs 400. Can you taste it?", "This [thing] costs [low]. This one costs [high]. Can you tell?"),
    ("skills", "common_trap", "mistake", "broll", "save", 2.6, "If your espresso tastes sour, you are fixing the wrong thing.", "If your [result] is [problem], you are fixing the wrong thing."),
    ("skills", "tutorial", "tutorial", "broll", "save", 1.7, "Here is how to pour a heart in under a minute.", "Here is how to [skill] in under [time]."),
    ("business", "case_study", "case_study", "raw", "follow", 2.2, "This cafe has six seats and makes more than the chain next door.", "This [small thing] makes more than the [big thing] next door."),
    ("news", "breakdown", "authority", "greenscreen", "question", 1.1, "Coffee prices just doubled, and it is not the weather.", "[Thing] just doubled, and it is not [obvious reason]."),
    ("mindset", "yap", "contrarian", "raw", "none", .6, "You do not need a morning routine, you need fewer decisions.", "You do not need [popular advice], you need [simple thing]."),
    ("own_work", "update", "personal", "vlog", "follow", .7, "I opened a coffee cart and nobody came.", "I [big step] and nobody came."),
    ("tools", "listicle", "list", "broll", "link", 1.9, "Three things I would never buy again for my coffee bar.", "Three things I would never [action] again for my [setup]."),
    ("skills", "breakdown", "secret", "screen", "save", 2.9, "Your tap water is ruining every cup, and there is a two cent fix.", "Your [everyday thing] is ruining every [result], and there is a [tiny price] fix."),
    ("business", "breakdown", "question", "raw", "question", .9, "Why does a flat white cost six dollars now?", "Why does [thing] cost [price] now?"),
]
LINKEDIN = ["We tracked every cup we sold for a month. The best seller was not the most profitable one.", "A regular told me our menu was too long. We cut it in half and sales went up.", "What a tiny coffee cart taught me about pricing.",
            "I said no to our biggest wholesale client. Here is why.", "Three questions I ask before buying any new machine.", "Our slowest hour turned out to be our most important one."]
WORDS = ["Let me show you what I mean.", "Most people start with the beans.", "The grind matters more than the machine.", "Change one thing at a time and taste it.", "Try it tomorrow and tell me what happened."]
iso = lambda d: d.isoformat().replace("+00:00", "Z")
ident = lambda n: f"{n:024x}"
POSTS, TRIALS, INSIGHTS = [], set(), {}


def growth(views, posted, day):
    """Most views arrive in the first days."""
    age = (day - posted.date()).days
    return 0 if age < 0 else int(views * (1 - .52 ** (age + 1)))


def make():
    n = 1
    for i in range(44):
        topic, form, hook_type, layout, cta, strength, hook, formula = IDEAS[i % len(IDEAS)]
        posted = NOW - timedelta(days=1 + i * 3.7, hours=R.randint(0, 9))
        group, seconds, luck = ident(0xF00000 + i), R.randint(24, 70), R.lognormvariate(0, .45)
        text = f"{hook}\n\n#coffee #homebarista"
        INSIGHTS[group] = {"seconds": seconds, "transcript": [[k * seconds / 6, (k + 1) * seconds / 6, w] for k, w in enumerate([hook, *WORDS])],
                           "tags": {"topic": topic, "structure": form, "hookType": hook_type, "layout": layout, "cta": cta, "subject": "coffee at home", "angle": "Small changes matter more than expensive gear.", "hook": hook, "formula": formula}}
        trial = i % 6 == 4
        if trial:
            TRIALS.add(group)
        for pf in ("instagram",) if trial else ("instagram", "tiktok", "youtube"):
            account, _, size = ACCOUNTS[pf]
            views = int(2600 * size * strength * luck * R.uniform(.7, 1.4) * (.3 if trial else 1))
            now = max(12, growth(views, posted, NOW.date()))
            POSTS.append({"_id": ident(n), "latePostId": group, "platform": pf, "platforms": [{"accountId": account}], "mediaType": "video", "content": text, "publishedAt": iso(posted), "isSharedToFeed": not trial, "_views": views, "thumbnailUrl": "demo",
                          "analytics": {"views": now, "likes": int(now * R.uniform(.03, .07)), "comments": int(now * R.uniform(.002, .009)), "shares": int(now * R.uniform(.004, .015)), "saves": int(now * R.uniform(.006, .03)), "videoDurationSeconds": seconds,
                                        **({"igReelsAvgWatchTime": seconds * R.uniform(280, 560), "reelsSkipRate": R.uniform(34, 62)} if pf == "instagram" else {})}})
            n += 1
    for i, text in enumerate(LINKEDIN * 2):
        posted, views = NOW - timedelta(days=2 + i * 8), int(900 * R.lognormvariate(0, .7))
        now = growth(views, posted, NOW.date())
        POSTS.append({"_id": ident(n), "platform": "linkedin", "platforms": [{"accountId": ACCOUNTS["linkedin"][0]}], "mediaType": "text", "content": text, "publishedAt": iso(posted), "_views": views,
                      "analytics": {"impressions": now, "likes": int(now * .021), "comments": int(now * .005), "shares": int(now * .002), "saves": int(now * .003)}})
        n += 1


make()
DATES = [NOW.date() - timedelta(days=k) for k in range(200, -1, -1)]


def per_day(pf, d):
    out = dict.fromkeys(("views", "impressions", "likes", "reactions", "comments", "shares", "saves"), 0)
    for p in POSTS:
        if p["platform"] == pf:
            when, a = datetime.fromisoformat(p["publishedAt"].replace("Z", "+00:00")), p["analytics"]
            new = growth(p["_views"], when, d) - growth(p["_views"], when, d - timedelta(days=1))
            total = max(1, a.get("views") or a.get("impressions") or 1)
            out["views"] += new
            for m in ("likes", "comments", "shares", "saves"):
                out[m] += round(new * a[m] / total)
    out.update(impressions=out["views"], reactions=out["likes"])
    return out


def followers(pf):
    account, now, _ = ACCOUNTS[pf]
    rows, count, luck = [], now, random.Random(pf)
    for d in reversed(DATES):
        rows.append({"date": d.isoformat(), "followers": count})
        count -= max(-4, int(luck.gauss(now / 900, now / 1100)))
    return rows[::-1]


PEOPLE = [("Mara Lindqvist", "instagram", "Which grinder was the cheap one in your last reel?", 2, 1), ("Theo Okafor", "instagram", "Would you come by our roastery for a video?", 7, 1), ("Yuki Brandt", "facebook", "Do you ship the beans to Austria?", 31, 1),
          ("Priya Castellan", "instagram", "The water tip worked, thank you so much!", 80, 0), ("Jonas Ferreira", "instagram", "Is the workshop on Saturday already full?", 260, 1)]
SAID = [("Lena Marsh", "Tried it this morning, huge difference.", 1), ("Sam Whitlock", "What temperature do you use?", 5), ("Noor Haddad", "Part two please!", 19), ("Felix Arden", "I disagree, the machine matters more.", 44)]
BY = {"instagram": "demo.coffee", "facebook": "Demo Coffee", "tiktok": "demo.coffee", "youtube": "democoffee", "linkedin": "Alex Demo"}
ago = lambda hours: iso(NOW - timedelta(hours=hours))


def answer(path, **q):
    if path == "analytics":
        return {"posts": POSTS, "pagination": {"pages": 1}, "overview": {"lastSync": iso(NOW)}}
    if path.startswith("posts/"):
        return {"platforms": [{"platform": "instagram", "platformSpecificData": {"trialParams": {}} if path[6:] not in TRIALS else {"trialParams": {"graduationStrategy": "SS_PERFORMANCE"}}}]}
    if path == "analytics/daily-metrics":
        return {"dailyData": [{"date": d.isoformat(), "platformMetrics": {pf: per_day(pf, d) for pf in ACCOUNTS}} for d in DATES if d.isoformat() >= q["fromDate"]]}
    if path == "accounts/follower-stats":
        return {"accounts": [{"_id": a, "platform": pf, "username": BY[pf], "currentFollowers": n} for pf, (a, n, _) in ACCOUNTS.items()], "stats": {a: followers(pf) for pf, (a, _, _) in ACCOUNTS.items()}}
    if path == "metrics/insights":
        return {"data": [{"date": d.isoformat(), "metrics": per_day("linkedin", d)} for d in DATES if d.isoformat() >= q["fromDate"]]}
    if path == "metrics/posts":
        out = []
        for p in POSTS:
            if p["platform"] == "tiktok":
                luck, secs, left, curve = random.Random(p["_id"]), p["analytics"]["videoDurationSeconds"], 1.0, {}
                for t in range(secs + 1):
                    curve[str(t)] = round(left, 3)
                    left *= luck.uniform(.82, .9) if t < 3 else luck.uniform(.955, .998)
                out.append({"postId": p["_id"], "externalPostId": None, "metrics": {"averageWatchTime": sum(curve.values()) * 1000}, "breakdowns": {"retentionCurve": curve}})
        return {"data": out, "pagination": {}}
    if path == "analytics/post-timeline":
        p = next(p for p in POSTS if p["_id"] == q["postId"])
        when = datetime.fromisoformat(p["publishedAt"].replace("Z", "+00:00"))
        return {"timeline": [{"date": d.isoformat(), "platform": p["platform"], "views": growth(p["_views"], when, d), "impressions": growth(p["_views"], when, d)} for d in DATES if d >= when.date()]}
    if path == "inbox/conversations":
        return {"data": [{"id": f"demo-{i}", "accountId": "a" * 24, "accountUsername": BY[pf], "platform": pf, "participantName": name, "participantUsername": name.lower().replace(" ", "."), "lastMessage": text, "updatedTime": ago(h), "unreadCount": unread,
                          "instagramProfile": {"followerCount": 300 + i * 420, "isFollower": i % 2 == 0} if pf == "instagram" else None} for i, (name, pf, text, h, unread) in enumerate(PEOPLE)], "pagination": {}}
    if path.startswith("inbox/conversations/"):
        _, _, text, h, _ = PEOPLE[int(path.split("/")[2].split("-")[1])]
        return {"messages": [{"id": "m1", "direction": "incoming", "message": "Hey, love your videos!", "createdAt": ago(h + 3)}, {"id": "m2", "direction": "outgoing", "message": "Thank you, that means a lot.", "createdAt": ago(h + 2)}, {"id": "m3", "direction": "incoming", "message": text, "createdAt": ago(h)}], "pagination": {}}
    if path == "inbox/comments":
        return {"data": [{"id": p["_id"], "commentCount": 1, "accountId": p["platforms"][0]["accountId"], "accountUsername": BY[p["platform"]], "platform": p["platform"], "content": p["content"]} for p in POSTS[:len(SAID)]], "pagination": {}}
    if path.startswith("inbox/comments/"):
        i = next(i for i, p in enumerate(POSTS) if p["_id"] == path.split("/")[2])
        name, text, h = SAID[i]
        return {"comments": [{"id": f"comment-{i}", "message": text, "createdTime": ago(h), "from": {"name": name, "username": name.lower().replace(" ", ".")}, "replies": []}]}
    return {}


def picture(id_):
    hue = random.Random(id_).randint(0, 359)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="hsl({hue} 45% 42%)"/><stop offset="1" stop-color="hsl({(hue + 50) % 360} 40% 16%)"/></linearGradient></defs>'
            f'<rect width="90" height="160" fill="url(#g)"/><circle cx="45" cy="70" r="17" fill="hsl({hue} 35% 78%)" opacity=".55"/><path d="M12 160c0-42 66-42 66 0z" fill="hsl({hue} 35% 78%)" opacity=".55"/></svg>').encode()


def prepare(write_json, insights_file):
    write_json(insights_file, INSIGHTS)


def refuse(*_):
    raise Refused("This is the demo, nothing gets sent.")
