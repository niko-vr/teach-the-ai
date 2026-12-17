# On-screen text for `ryze-demo.mp4`

The current `docs/video/ryze-demo.mp4` (1:59, recorded 17 Dec 2026 on the new design) has **no burned-in captions, titles or end cards**.

Everything visible in the video is the live app at `https://teach.freebuff.site`: the site header, the landing card, the session thread, the composer, the **Demo mode — recorded answers** banner, and the gap map with the **Explanation check: 6/10**. No text or badge is added in the edit.

The only non-app element is the pointer arrow, which follows the real Playwright mouse actions because browser video capture does not record the operating-system cursor.

## Earlier cut

The previous 82.6 s recording had 16 English captions in a top bar, which covered the app header. That cut and its captions are superseded. The current task asks for a recording that adds nothing that is not in the live app, so the new video has no caption bar.

Exact flow, inputs, ffprobe output and stills for the current file are in [`README.md`](README.md).
