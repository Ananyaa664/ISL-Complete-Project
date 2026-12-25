# ISL Studio — Sign Media Library (`/public/signs/`)

This directory stores human-performed Indian Sign Language (ISL) video clips and extracted poster thumbnails indexed by `manifest.json` (`schema_version: "2.0.0"`) and served at `/signs/...` by Express (`server.ts`).

## Current Library Status

- **Total vocabulary concepts indexed:** `91` (EN / HI / KN + aliases)
- **Human-performed MP4 videos available:** `85` (`93.4%` coverage)
  - **23 clips** — AI4Bharat INCLUDE (Zenodo `4010759`, `CC BY 4.0`, `640×360` H.264 `yuv420p`)
  - **62 clips** — ISLRTC Official Dictionary (`islrtc.nic.in`, `560×316` H.264 `yuv420p`; verify redistribution terms before public release)
- **GIFs / standalone photos:** `0` / `0` (85 matching `*_poster.jpg` video frame thumbnails are stored alongside each MP4 for instant sequence previews)
- **Human verification status:** `0` `verified`, `85` `pending_human_validation` (requires review by a qualified ISL signer)
- **Missing concepts awaiting recording/import (`6`):** `LATER`, `ONE`, `TWO`, `THREE`, `FOUR`, `FIVE`

See `MISSING_SIGN_REPORT.md` (and `GET /api/isl/report`) for the full category breakdown and missing-sign list.

## Structure

```text
public/signs/
  manifest.json            # schema_version 2.0.0 (91 entries, trilingual aliases)
  MISSING_SIGN_REPORT.md   # generated coverage & licensing report
  greetings/
  pronouns/
  family/
  people/
  education/
  emergency/
  communication/
  emotions/
  questions/
  daily/
  fingerspelling/          # optional verified ISL A–Z assets
```

## Sources & Licensing

- **AI4Bharat INCLUDE** (IIT Madras) — `https://zenodo.org/records/4010759` (`CC BY 4.0`). Extracted directly from INCLUDE archives and transcoded to H.264 MP4 (`640×360`, `yuv420p`, `+faststart`, muted).
- **ISLRTC Official Dictionary** — `https://www.islrtc.nic.in/`. Educational reference clips (`560×316` H.264); verify redistribution permissions before public deployment.
- **ISL-CSLTR** (Mendeley DOI `10.17632/kcmpdxky7p`, `CC BY 4.0`) — continuous sentence-level reference for future expansion.

## Rebuilding & Validation

After adding or replacing media files:

```bash
npx tsx scripts/build_full_manifest.mjs
node scripts/validate_isl_media.mjs
```
