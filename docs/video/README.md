# Demo video — `docs/video/ryze-demo.mp4`

Screen recording of the live site `https://teach.freebuff.site` on the current design, showing the recorded replay demo for the Ryze Hacks submission.

| Property | Value |
| --- | --- |
| File | `docs/video/ryze-demo.mp4` |
| Duration | 1:59.37 (119.37 s, 3,580 frames at 30 fps), under 3 minutes |
| Size | 1,935,363 bytes (1.85 MiB) |
| Video | H.264 High, level 4.0, `yuv420p`, 1440×900, 30 fps, MP4 with `faststart` (`moov` before `mdat`) |
| Audio | None (`-an`) — no voice |
| Source | Live production site `https://teach.freebuff.site`, replay adapter, no API key or account |
| On-screen text | None added. No captions, titles or end cards; all text is the live app. A pointer indicator follows the real mouse actions. |
| Stills | `docs/video/stills/01-landing.png`, `02-question.png`, `03-gap-map.png`, `04-score.png` (1440×900, extracted from this MP4) |

This video replaces the earlier 82.6 s recording that showed the older, larger layout. The page is the same live build that judges open: the current `public/index.html` on `main` (64,261 bytes, SHA-256 `45b7c11203f241383605d2ec88ee6240d8c404a963c93494e37d0c92c559eef4`).

The recording shows the real app on the live site driving the recorded replay transcript: the student picks a topic and school level, explains photosynthesis, Pip asks four questions, and the gap map opens with the corrected marks. The **Demo mode — recorded answers** banner is visible from the first question through the gap map, so replay mode is not shown as a live model.

## How this video was captured

This is a **browser capture on the cloud machine**: headless Playwright Chromium (`playwright@1.66.0`) with `recordVideo`, viewport 1440×900, locale `en-US`, light colour scheme. It is not a native computer-use screen capture.

No app code, deploy or live data changed. Nothing was edited or staged to look different from the live app:

- The take was **not cut** except to remove the page load-in at the start and the trailing capture tail. The full session plays in one continuous run.
- The script failed the take if the page did not show the expected result. It checked the landing choice (**Photosynthesis**, **Middle**), the demo banner on every question, the question labels and texts, and the gap map: 6 `.gap-correct`, 0 `.gap-missing`, 1 `.gap-wrong` (**Soil contribution**), `6/10` in the Explanation check, the meta pill `Photosynthesis · Middle · demo mode`, and the `Demo mode — recorded answers` banner.
- Playwright video does not capture the operating-system cursor. A small pointer arrow is drawn in the page at the real mouse position; every move and click is a real Playwright mouse action at the element's coordinates. No other element is added to the page.

The raw capture was a VP9 WebM at 25 fps, 1440×900. The page load-in at the start and the trailing capture tail were trimmed, and the file was encoded to H.264 at 30 fps with `ffmpeg-static` 7.0.2 (start trimmed, `-t 119.37`):

```sh
ffmpeg -y -ss <trim> -i raw.webm -t 119.37 -vf "fps=30" \
  -map_metadata -1 -c:v libx264 -preset slow -crf 23 -profile:v high -level 4.0 \
  -pix_fmt yuv420p -movflags +faststart -an docs/video/ryze-demo.mp4
```

## What the video shows

1. **0:00–0:07** — Landing screen: `Explain it. Find your gaps.`, the five topic chips, **Middle** selected, **Start explaining** and **Watch example**. The pointer moves to **Photosynthesis**.
2. **0:07–0:12** — **Photosynthesis** is clicked (the input now shows it; **Middle** stays selected), then **Start explaining**. The session opens with Pip's intro.
3. **0:12–0:29** — The explanation is typed into **Your explanation** and sent. Pip asks **“What are chloroplasts?”** with **Question 1 of 4** and the **Demo mode — recorded answers** banner. The pointer parks in the right margin while typing.
4. **0:29–0:38** — Hold on question 1 with the explanation, the banner and the full composer visible.
5. **0:38–0:46** — Answer 1 is typed and sent. Pip asks **“How does the plant turn the chlorophyll into sugar?”**
6. **0:46–0:53** — Hold on question 2, scrolled to the bottom so the composer and composer hint are fully visible.
7. **0:53–1:02** — Answer 2 is typed and sent. Pip asks **“What happens to the oxygen the plant gives off?”**
8. **1:02–1:09** — Hold on question 3.
9. **1:09–1:17** — Answer 3 is typed and sent. Pip asks **What do you mean by "split" the water?**
10. **1:17–1:24** — Hold on question 4.
11. **1:24–1:31** — Answer 4 is typed and sent. The gap map opens at the top.
12. **1:31–1:39** — Hold the top of the gap map: meta pill `Photosynthesis · Middle · demo mode`, the **Demo mode — recorded answers** banner, and the first Correct cards.
13. **1:39–1:50** — Smooth scroll down through six Correct cards: **Energy source**, **Plant inputs**, **Chloroplast function**, **Sugar production**, **Water role**, **Oxygen release**.
14. **1:50–1:59** — Hold the bottom: **Soil contribution** **Wrong** with the student's quote “it also gets some food from the soil”, **Think about** “Where does most of a plant's food come from?”, **Search** `plant nutrition photosynthesis`, the **Explanation check: 6/10** with its caveat, the **Pip says** summary, and **Explain again / New topic / Copy gap map**. End on the result screen.

## Exact inputs

Topic: **Photosynthesis**. School level: **Middle**.

Explanation:

```text
Photosynthesis is how plants make their own food. They take in sunlight, carbon dioxide and water. The sunlight is the energy that powers it. Inside the leaves there are tiny green parts called chloroplasts. The plant turns these into sugar and gives off oxygen. It uses the sugar to grow, and it also gets some food from the soil.
```

Answer 1:

```text
They catch the light with chlorophyll, the green colour, and that starts the reaction.
```

Answer 2:

```text
I'm not sure how it turns it into sugar. I think the light energy starts a reaction, and the plant makes sugar and gives off oxygen.
```

Answer 3:

```text
I think it is left over when the water is split, so it just goes out.
```

Answer 4:

```text
I'm not really sure. I think the water gets broken apart somehow, and the oxygen is left over.
```

## ffprobe output

```text
index=0
codec_name=h264
profile=High
codec_type=video
width=1440
height=900
pix_fmt=yuv420p
level=40
r_frame_rate=30/1
avg_frame_rate=30/1
nb_frames=3580
format_name=mov,mp4,m4a,3gp,3g2,mj2
duration=119.367000
size=1935363
bit_rate=129708
```

```text
Duration: 00:01:59.33, start: 0.033008, bitrate: 129 kb/s
Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1440x900 [SAR 1:1 DAR 8:5], 126 kb/s, 30 fps, 30 tbr, 15360 tbn (default)
```

Verification results:

- `ffmpeg -v error -i docs/video/ryze-demo.mp4 -f null -` exits 0: the file decodes end to end.
- One video stream, no audio stream.
- `blackdetect` reports no black frames (`d=0.1`, `pix_th=0.10`).
- `moov` is before `mdat` (`faststart`; offsets 36 and 43,236).
- Size 1,935,363 bytes, under 8 MB and under GitHub's 100 MB blob limit.
- SHA-256 of the MP4: `8d88abb8d5ad4a0960c424d150d44c5e6cd0261a7c6200746443d34d407aefcb`.

## Stills from the video

All four are full 1440×900 PNG frames extracted from `docs/video/ryze-demo.mp4`:

| File | Time | Shows |
| --- | --- | --- |
| [`stills/01-landing.png`](stills/01-landing.png) | 0:10.0 | Landing screen with **Photosynthesis** in the topic box, **Middle** selected, all five chips, and the pointer over **Start explaining**. |
| [`stills/02-question.png`](stills/02-question.png) | 0:33.6 | Explanation sent, Pip asks **“What are chloroplasts?”**, **Question 1 of 4**, the **Demo mode — recorded answers** banner, and the full composer. |
| [`stills/03-gap-map.png`](stills/03-gap-map.png) | 1:37.2 | Top of the gap map: **Your gap map**, meta pill, demo banner, **Energy source**, **Plant inputs**, **Chloroplast function**, **Sugar production**, start of **Water role** below the fold. |
| [`stills/04-score.png`](stills/04-score.png) | 1:53.6 | Bottom of the gap map: **Oxygen release** Correct, **Soil contribution** Wrong (quote, Think about, Search), **Explanation check: 6/10**, caveat, **Pip says** summary, and the three action buttons. |

No frame shows a clipped heading or a cut-off button at these points. The app's own scroll behaviour is visible while scrolling the gap map; the stills at the top and bottom hold positions show the full width of the cards and controls.
