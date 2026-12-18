# Block3D Studio

For narrated multi-actor stories, start with [the asset plan](UPGRADE.md)
and [the production workflow](PRODUKSI.md). They use the Remotion skill
in a separate working copy. The commands below apply to the Vite app.

## Vite preview

Run npm ci and npm run dev from the repository root with Node 22.12 or later.
The studio starts with a silent camera preview. Copy src/projects/preview.ts to
src/projects/story.local.ts to create a local project. Keep its default export
and add shots and narration using src/types/story.ts. Restart Vite after creating
the file. Optional ledger labels use VITE_LEDGER_TITLE and VITE_LEDGER_ENTRY
in .env.local. These labels and the local project are included in local builds.

## Export

Install Chromium with npx playwright install chromium. With the dev server
running, capture portrait frames with the following command.

    node scripts/render-project.mjs --url http://localhost:3000 --width 720 --height 1280 --no-letterbox

For optional voice-over, install edge-tts and FFmpeg on PATH. This command
sends each narration line to Microsoft Edge TTS and writes portrait/audio/narration.wav.

    node --import tsx scripts/story-voice.mjs

Combine the frames and voice track with FFmpeg.

    ffmpeg -framerate 24 -i frames-proyek/frame_%04d.png -i portrait/audio/narration.wav -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart output.mp4

The skill under blocky-3d-story-video includes its own template and dependencies.
See [the sound catalogue](extra-sounds/INDEX.md) for recording IDs, credits and
how to prepare WAVs for Remotion. The Vite export above only muxes narration.
