# Content OS

**All your social channels in one local Mac app.** Instagram, TikTok, YouTube and LinkedIn side by side, every video with an outlier score, what works and what doesn't, and one inbox for messages and comments.

It runs on your Mac and is not reachable from the internet or your network. No framework, no Python packages: plain Python, JavaScript and a small Swift window. Take it as the base for your own system.

![Overview](docs/overview.png)

## Try it without an account

```bash
git clone https://github.com/Jnooo-cloud/content-os.git
cd content-os
python3 server.py --demo
```

Open http://127.0.0.1:4848. Everything in the demo is made up, and so are the screenshots here.

## Use it with your channels

You need a Mac with macOS 14 or later, Apple's command line tools (`xcode-select --install`) and a [Zernio](https://zernio.com) account. Zernio is the service that talks to the platforms. Two connected channels are free there, more cost money ([pricing](https://zernio.com/pricing), checked December 2026).

1. Connect your channels in Zernio and create an API key.
2. Copy the key, then save it in your Keychain. The command reads it from the clipboard, so it does not end up in your terminal history:

   ```bash
   security add-generic-password -U -a "$USER" -s zernio-api-key -w "$(pbpaste)"
   ```
3. Build and install the app:

   ```bash
   app/build.sh
   ```
4. Open **Content OS** from Applications. Closing the window stops everything.

You can also skip the app and run `python3 server.py`. After you change a file, run `app/build.sh` again, the app has its own copy.

## What's in it

- **Overview and channels:** views, followers and engagement, compared with the period before
- **Videos:** every post with an outlier score, filters, growth curve and the point where people drop off
- **Posts:** written LinkedIn posts
- **What works and Hooks:** topic, format, hook, layout and ending of your videos, ranked by outlier score (optional, see below)
- **Inbox:** Instagram and Facebook messages plus comments from your channels, with replies

| | |
|---|---|
| ![What works](docs/works.png) | ![Inbox](docs/inbox.png) |

## How the outlier score works

Views divided by the median views of the channel's posts from the 90 days before. 1x is normal for you, 3x is a hit. This is the [formula Sandcastles uses](https://help.sandcastles.ai/glossary), with two changes: only posts of the same kind are compared (trial reels would drag the median down), and posts younger than 3 days never count as a baseline. It needs at least 3 earlier posts. With fewer than 5 the score shows a `~`.

## Turn on What works and Hooks

This part is off by default, because it downloads your own videos and uses your Claude plan. It transcribes each new video on your Mac, then Claude Code sorts it into the categories in `taxonomy.json`. Claude gets the transcript, the caption and three frames per video.

It needs an Apple Silicon Mac and:

```bash
brew install ffmpeg yt-dlp uv
uv tool install parakeet-mlx
```

plus [Claude Code](https://code.claude.com), signed in. Then edit `config.json`:

```json
{
  "insights": true,
  "about": "German creator, home coffee and small cafes",
  "language": "English",
  "names": { "Sam Remo": "Sanremo" }
}
```

`about` tells Claude what your channel is about. `language` is the language of the short summaries. `names` fixes words the transcription keeps getting wrong.

**Replace the topics in `taxonomy.json` with your own first.** The ones in there are only a starter set. If you change them later, delete `tags` and `tagTries` in `insights.json` and sync again. The first run can take a while if you have many videos.

## Privacy

- The server only listens on `127.0.0.1` and refuses requests from other websites.
- Your key stays in the Keychain. It is only sent to Zernio.
- Numbers, pictures and transcripts are stored in `~/Library/Application Support/Content OS/`, or in `cache/` if you run `server.py` directly. Direct messages and comments are never saved.
- It only reads, with one exception: a reply goes out when you press Send, once, without a retry.
- "Done" in the inbox is a local note. Nobody gets a read receipt.

## What the platforms don't give you

- **Instagram** has no drop-off curve in its API. If you posted the same video on TikTok or YouTube, you see that curve instead.
- **LinkedIn** counts impressions, so it is never added to your views. Single posts only show up if you published them through Zernio or imported them there. Only personal profiles are tested.
- **Messages:** TikTok does not share them for EU accounts, LinkedIn not at all, YouTube has none.
- **Replies on Instagram and Facebook** are allowed for 7 days after the person's last message. After 24 hours they go out with Meta's tag for replies written by a person, so don't automate them.
- One account per platform works best. With two on the same platform, their daily views are added up.

## Files

| File | What it does |
|---|---|
| `server.py` | Gets the data, calculates scores, serves the page |
| `inbox.py` | Messages, comments, replies |
| `insights.py`, `taxonomy.json`, `config.json` | Transcribing and sorting videos |
| `demo.py` | Made-up data for the demo |
| `web/` | The interface |
| `app/` | Mac window, icon, build script |

## Good to know

This is a side project that I share as it is. No support and no planned updates, so fork it and make it yours. It is not affiliated with Zernio, Sandcastles or any of the platforms.

MIT license. The Geist font has its own license in `web/fonts/OFL.txt`. The categories follow common short-form formats as used by Sandcastles and Kallaway.
