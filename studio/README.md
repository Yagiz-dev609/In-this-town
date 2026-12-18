# Town Studio

A streaming studio that runs in your browser, made for interactive streams on YouTube and Twitch.
Build scenes from your camera, screen, game, pictures, text and a live chat box. Then go live on
YouTube and Twitch at the same time, and let viewers change the stream with chat commands.

Use **Chrome or Edge** on a computer, or **Chrome on an Android phone** (see "On a phone" below).

## Quick start

1. Install [Node.js](https://nodejs.org) (LTS) and ffmpeg.
   - Windows: `winget install Gyan.FFmpeg`
   - macOS: `brew install ffmpeg`
   - Linux: `sudo apt install ffmpeg`
2. Start the relay:
   - Windows: double-click `studio/start.bat`
   - macOS / Linux: run `./studio/start.sh`
3. The studio opens at **http://localhost:8090**. Keep the relay window open while you stream.
4. Open **Settings → Stream**, turn on YouTube and/or Twitch, and paste your stream keys.
5. Press **Start streaming**.

Without the relay you can still build scenes, record, and stream to Twitch directly over WHIP (see below).

## On a phone

Open **https://yagiz-dev609.github.io/In-this-town/studio/** in Chrome. Nothing to install.
(This address works once GitHub Pages is turned on for the repository: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.)

- Tabs along the bottom switch between Scenes, Sources, Audio, Chat and Go live.
- Tap a source in the preview to select it, drag to move it, and pinch with two fingers to resize it.
- Camera sources can use the front or back camera (Properties → Which camera).
- **Going live:** Twitch goes straight from the phone. In Settings → Stream → Twitch, set "Send through" to Direct (new phones set this for you).
  YouTube needs the relay, which runs on a computer.
- Recording works and saves to Downloads.
- Keep Chrome open on the studio screen while you're live. Switching apps or locking the phone pauses the stream.
  The screen stays on by itself while you're live or recording.
- Phones can't capture the screen, so the In This Town game can't be added on a phone. Stream the game with PRISM instead.

## What it does

**Scenes and sources**
- Scenes with cut, fade, slide and fade-to-black transitions. Keys `1`–`9` switch scenes.
- Sources: screen / window / tab capture (with sound), camera, microphone, image, video or sound file,
  text (with `{time}` and `{date}`), countdown, color or gradient, **chat box** and **alert box**.
- Drag and resize in the preview, with snapping to the edges and center. Corners keep the shape; sides stretch.
- For each source in each scene: crop, rotate, flip, opacity, brightness, contrast, saturation, hue, blur,
  rounded corners, circle crop and **green screen** (chroma key).
- A source can be in several scenes (+ → "Add one you already have").

**Audio**
- A mixer with volume, mute, level meters and "listen in headphones" for each source.
- A limiter on the stream mix stops clipping. Microphones have noise suppression, echo cancellation and auto gain.

**Going live**
- YouTube, Twitch and any other RTMP server at the same time, through the relay.
  If one platform fails, the others keep going.
- Twitch, or any WHIP server, directly from the browser, with no relay.
- Recording to MP4 or WebM, saved to disk as it records, with pause.
- **Projector**: the program output in its own window, for a second screen or a capture card.

**Interactive**
- Twitch chat (no login needed) and YouTube chat (needs a YouTube Data API key) in one chat dock,
  plus an on-stream chat box.
- Alerts with a chime for bits, Super Chats, subs, gifted subs, memberships, raids and first-time chatters.
- **Chat commands** that viewers can use. Each one can show an alert, switch the scene, show or hide a source,
  or play a sound. Each has its own cooldown and can be limited to everyone, subs, or mods only.
  By default: `!hype` (alert), `!wave` (sound) and `!scene <name>` (mods only).
- Test any of it from the chat dock's test box. Only you see those messages.

## Streaming In This Town

Click **Open In This Town** at the top. The game opens in a new tab, and **Capture it** adds a
screen-capture source: pick the game's tab and tick "Share tab audio" to get its sound too.
The game reads Twitch and YouTube chat by itself (set it up in the game's own settings).

## The relay

Browsers can't send RTMP, the protocol YouTube and Twitch use, so `studio/relay` does it for the page.
The page sends its video to the relay over a local WebSocket, and ffmpeg sends it on to every platform you turned on.

- **Relay encodes with x264** (default): the best match for YouTube and Twitch (CBR, 2-second keyframes).
  If the status bar says "relay too slow", pick a faster x264 preset.
- **Browser encodes H.264**: the browser does the video encoding and the relay only repackages it.
  This uses very little CPU on the relay.

Settings (environment variables): `PORT` (default 8090), `HOST` (default `127.0.0.1`, this computer only),
`FFMPEG` (path to ffmpeg), and `ALLOW_ORIGIN` (extra page addresses allowed to use the relay, e.g. `https://you.github.io`).

Stream keys are saved only in your browser and sent only to your own relay. They are left out of exports.

## Twitch without the relay (WHIP)

Settings → Stream → Twitch → Send through: **Direct from the browser (WHIP)**. It uses your Twitch stream key.
Twitch's WHIP ingest is newer than RTMP. If Twitch refuses the browser, switch back to the relay.
YouTube does not take WHIP, so YouTube always goes through the relay.

## YouTube chat

Make an API key in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) and turn on
**YouTube Data API v3** for it. In Settings → Chat, paste your **live video link**. An `@handle` works too,
but looking up the live costs much more of the free daily limit.

## Tips

- Keep the studio tab open, and don't minimize its window while you're live. Browsers slow down hidden tabs.
- Right-click a source in the preview for quick actions. Double-click opens Properties.
- Settings → Hotkeys & project lists every shortcut, and has export and import for your scenes.
