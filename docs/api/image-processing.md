# Image upload limits, validation and processing

Status: implemented 2026-11-17 (unstaged), Phase 1 Wave 3a, owner decisions 3 and 7 (`docs/decisions.md`). Local verification only: no OCI call, no real Stack token, no Cloudinary call (Cloudinary is a test double in the tests).

Code: `backend/imageProcessing/` (pipeline, no dependency on storage or HTTP), `backend/middleware/uploadLimits.ts` (Multer and request-size guards), `backend/routes/imageRoute.ts` (the upload route), `backend/config/env.ts` (`maxUploadBytesFrom`).

## 1. Approved limits (do not raise without owner approval)

| Limit | Value | Where enforced |
|---|---|---|
| Per-file size (`fileSize`) | 10 MiB (10,485,760 bytes). `MAX_UPLOAD_BYTES` may lower it, never raise it | Multer, `config.maxUploadBytes` |
| Files per request (`files`) | 10 | Multer |
| Multipart parts (`parts`) | 11 | Multer |
| Text fields (`fields`) | 0 (any text field is rejected) | Multer |
| Field value size (`fieldSize`) | 1 KiB | Multer |
| Field name size (`fieldNameSize`) | 32 bytes | Multer |
| Header pairs per part (`headerPairs`) | 20 | Configured, but see finding F1 (no effect in the installed busboy) |
| Allowed file field name | exactly `images` | Multer `array("images", 10)` |
| Aggregate request size | `files x fileSize + 64 KiB` = 10 x 10 MiB + 64 KiB = 104,923,136 bytes | `requestSizeGuard`, before Multer |
| Formats | JPEG (jpg, jpeg), PNG, WebP, GIF. SVG and everything else rejected | content check |
| Pixels | at most 8,000 per side and 40,000,000 in total (for animations: width x height x frames) | header check, then sharp `limitInputPixels` |
| Animation frames | at most 200 (agent proposal, bounds decode memory; not an owner-approved number) | header check |

`MAX_UPLOAD_BYTES` parsing: digits only (after trimming), integer from 1 to 10 MiB. Values above 10 MiB are capped at 10 MiB. Empty, `0`, negative, decimal, hex, exponent, half-parsed (`10abc`) or unsafe values use 10 MiB. `.env.example` documents it.

## 2. Request flow (`POST /images/upload/:collectionId`)

1. Authentication (`requireAuth`), then the per-user upload limiter (unchanged; 30 requests and 300 files per user per 15 minutes).
2. `requestSizeGuard`:
   - `Content-Length` present and above the aggregate maximum: 413 before any byte of the body is read. Malformed or conflicting `Content-Length` values are refused by Node's HTTP parser with 400 before the route runs. Node delivers at most the declared number of bytes, so a header that is too small cannot make the server read more, and one that is too large ends in an aborted request (temp files removed).
   - `Content-Length` absent (chunked transfer): the bytes received are counted and the request is answered 413 once the same maximum is crossed. The rest of the body is discarded for at most one second so an honest client can still read the response, then the connection is closed. Multer's own per-file, file-count, part and field limits apply in every case, so a missing length never bypasses them.
3. Multer (`dest: "uploads/"`, disk temporary files, the limits above). An early filter refuses a file whose declared MIME is not `image/jpeg`, `image/png`, `image/webp` or `image/gif`, or whose client extension is not `jpg`, `jpeg`, `png`, `webp` or `gif` (a name without extension is allowed; only the content decides the type).
4. `mapUploadError`: multipart parse failures that Multer reports as plain errors (oversized part headers, missing boundary, truncated or aborted body) become 400; file-system errors stay 500.
5. Per-user file budget, then collection ownership check (404 for another user's collection, before any image is decoded).
6. For every file, one at a time: `processImage` (section 3) with `variants: ["original"]`, declared MIME and client name for the checks only. The sanitized bytes are written to `uploads/<multer name>.sanitized.<ext>` where `<ext>` comes from the detected type. If any file is rejected the whole request is rejected and nothing has been uploaded.
7. Only then, sequentially, each sanitized file is uploaded to Cloudinary (still the storage backend; removal is a later wave) and the image row is inserted with the authenticated owner.
8. Every temporary file (Multer's and the sanitized copies) is removed before the response, on success, on every rejection and on every error path.

The client file name is used only for the extension check. It is never part of a temp path, a storage option, a response body or a response header.

## 3. Validation steps (`inspectImageFile`)

1. Read the first bytes: JPEG (`FF D8 FF`), PNG, GIF (`GIF87a`/`GIF89a`) or WebP (`RIFF....WEBP`) signature, otherwise rejected (`unsupported_format`). The detected type is the only type used afterwards.
2. The declared MIME (parameters stripped, case-insensitive) must equal the detected type (`declared_type_mismatch`).
3. The client extension, when present, must be allowed (`extension_not_allowed`). An allowed but different extension (a PNG named `.jpeg`) is accepted: the output extension is derived from the content.
4. sharp reads the header (no pixel decoding): its format must agree with the signature (`format_mismatch`); width and height must be integers of at least 1 and at most 8,000 (`bad_dimensions`); frames at most 200 (`too_many_frames`); width x height x frames at most 40,000,000 (`too_many_pixels`). A file of a few dozen bytes that declares 60,000 x 60,000 pixels is refused here.
5. The full decode in the pipeline uses `failOn: "warning"` and `limitInputPixels: 40,000,000`, so truncated, damaged or malformed data fails instead of producing a partial image (`decode_failed`).

All reasons map to the same client message (section 6); the reason is kept only inside the `ImageRejectedError` object.

## 4. Pipeline (`processImage(filePath, options)`)

Input: a temporary file path (plus optional declared MIME and client name for validation). Output, all in memory (`Buffer`), nothing persisted:

| Variant | Content | Format |
|---|---|---|
| `thumbnail` | 320 x 320 square, `cover` fit with sharp's `attention` strategy (crops around the most salient area instead of the centre). A source smaller than 320 px is upscaled so the size is always 320 x 320 | WebP, quality 80, alpha quality 100, effort 4 |
| `preview` | longest edge at most 960 px, aspect ratio kept, never upscaled | WebP, quality 85, alpha quality 100, effort 4 |
| `original` | full resolution, sanitized re-encode (below) | detected format |

Every variant: the EXIF orientation is applied first (`rotate()`), then no metadata is written (sharp's default; `keepMetadata` and `withMetadata` are never called). EXIF, GPS, IPTC, XMP, ICC profile and the orientation tag are absent from all outputs (tested on JPEG, PNG and WebP with generated metadata; IPTC and a JPEG comment segment on JPEG). A CMYK or wide-gamut source is converted to sRGB before the profile is dropped (so colours stay correct), checked with a generated CMYK JPEG.

The result also carries `source` (detected type, header size, frames, animated, alpha) and, per variant, `contentType`, `extension` (from the content type through a fixed table that matches `storage/keys.ts`), `width`, `height`. `variants` selects what to produce; the route asks only for `original` because nothing consumes the thumbnail and preview yet.

### Encoding decisions for the sanitized original (proposal, awaiting owner view)

| Detected | Output | Settings | Notes |
|---|---|---|---|
| JPEG | JPEG | quality 90, 4:2:0, baseline | Lossy re-encode (a second generation). Alpha does not exist. |
| PNG | PNG | zlib level 6 | Lossless. Alpha kept. Output can be larger than the input (the 7.4 MiB test PNG became 9.4 MiB). |
| WebP | WebP | quality 90, alpha quality 100, effort 4 | Lossy re-encode, also for a lossless source (sharp cannot tell). Animated WebP keeps all frames. |
| GIF | GIF | effort 7 | Animated GIFs keep all frames and timing. Palette quantisation can change colours slightly. |

Animated inputs: the original keeps the animation (up to 200 frames and 40 MP in total); thumbnail and preview use the first frame only. Alpha: kept in the original and in the WebP variants. EXIF orientation is not applied to animated originals unless the decoder does so (animated GIF has no EXIF).

Choice rationale: keeping the detected format preserves what the user uploaded (transparency, animation) and keeps the content type honest. The cost is one more lossy generation for JPEG and WebP; quality 90 keeps it visually close. Converting every original to one format (for example WebP) was not chosen because it changes the file type the user downloads; it can be revisited with the owner.

## 5. Resource limits

| Control | Value |
|---|---|
| sharp operation cache | off (`sharp.cache(false)`) |
| libvips threads (`sharp.concurrency`) | 2 |
| Decode access | `sequentialRead: true` (row streaming where the format allows) |
| Encode time limit | 30 s per operation (`timeout`) |
| Images processed at once in the process | 2 (FIFO limiter shared by every caller, so a later background job shares the same cap) |
| Per request | files are processed one at a time; at most one decoded image per request |
| Pixel limits | header check, then `limitInputPixels` 40,000,000 |
| Disk | at most 10 files x 10 MiB of Multer temp files plus the sanitized copies; all removed before the response |

The `variants` are produced one after another from the temporary file, so a decoded image is never held for more than one operation at a time.

### Measured memory and time (this machine, Windows x64, Node 22.19.0, sharp 0.35.5, generated gradient images, one image per fresh process, baseline RSS 49 MB)

| Input | File size | Variants | Time | Peak RSS growth |
|---|---|---|---|---|
| JPEG 8000 x 5000 (40 MP) | 0.38 MiB | all three | 1.3 s | 256 MB |
| JPEG 8000 x 5000 | 0.38 MiB | original only | 0.8 s | 251 MB |
| PNG 8000 x 5000 | 7.4 MiB | all three | 3.7 s | 57 MB |
| PNG 8000 x 5000 | 7.4 MiB | original only | 2.8 s | 41 MB |
| JPEG 5000 x 4000 (20 MP) | 0.2 MiB | all three | 1.1 s | 132 MB |
| WebP 6000 x 4000 (24 MP) | 0.15 MiB | all three | 6.7 s | 280 MB |
| WebP 6000 x 4000 | 0.15 MiB | original only | 6.1 s | 278 MB |

JS heap stayed at about 8 MB: the memory is native (libvips). Growth is bounded by the pixel limit (roughly 6 to 7 bytes per pixel for the worst JPEG and WebP at 40 MP), not by the input file size. With two concurrent images the worst case is about twice that. The owner should size container memory limits with this in mind (information only; no infrastructure change was made). The numbers come from a one-off script (not committed) and are not a benchmark of the target ARM64 nodes. WebP encoding is the slowest step (about 0.25 s per megapixel here); a 40 MP WebP original may approach several seconds and still fits the 30 s limit.

## 6. Failure modes and responses

| Situation | Status | Body |
|---|---|---|
| Aggregate request over `files x fileSize + 64 KiB` (by `Content-Length`, or counted when chunked) | 413 | `{"error":"Request too large"}` |
| One file over the per-file limit | 413 | `{"error":"File too large"}` |
| More than 10 files or 11 parts, any text field, field name or value over its limit, wrong field name, declared type or extension not allowed, malformed multipart (bad boundary, oversized part headers, truncated body) | 400 | `{"error":"Invalid upload"}` |
| No file in the request | 400 | `{"error":"No image files provided"}` |
| Content problem: signature not JPEG/PNG/WebP/GIF (including SVG), declared MIME differs from the detected type, truncated or malformed image, dimensions or pixel count over the limit, too many frames | 400 | `{"error":"Invalid image file"}` |
| Collection not found or not yours | 404 | `{"error":"Collection not found"}` |
| Per-user rate or file budget | 429 | `{"error":"Too many requests, please try again later"}` with rate-limit headers |
| Missing or invalid authentication | 401 | unchanged |
| Storage (Cloudinary) or database failure, other unexpected error | 500 | `{"error":"Image upload failed"}` |

Messages never contain file names, paths, decoder output or limits. If one file of a request is rejected, no file of that request is uploaded.

## 7. Findings and deviations

- F1 (limit has no effect). Multer passes `headerPairs` to busboy 1.6.0, which ignores it and applies its own constants: 2000 header pairs and 16 KiB per part header block (`node_modules/busboy/lib/types/multipart.js`). The approved value 20 is configured but not enforced; a part with 40 headers is accepted (tested). The exposure is bounded by the 16 KiB per-part block, the 11-part limit and the aggregate size cap. Enforcing 20 would need our own multipart header parsing, which was not done. Owner and Security to decide whether that is needed.
- F2 (`parts` and `fields`). With `fields: 0` and `files: 10`, the `files` and `fields` limits trip before the `parts` limit in the real route, so `parts: 11` cannot be the cause of a rejection there. It is still configured. The tests exercise it against a Multer instance built from the same values with only the field limit relaxed.
- F3 (chunked over-limit). An over-limit chunked request gets a 413 and is closed after one second of discarded input; a client that keeps sending may see a connection reset instead of the 413.
- F4 (animation frame limit). 200 frames is an engineering proposal, not an owner-approved value.
- F5 (re-encode is lossy for JPEG and WebP). Section 4.

## 8. Not done yet (intentionally)

- Thumbnails and previews are produced by the module and tested, but the route does not call them, store them or reference them in the database or API. No storage adapter (memory or OCI) is called by the route.
- Cloudinary is still the upload target and is not removed.
- No asynchronous job or outbox; processing runs inside the HTTP request.
- No email-verification gate, consent gate or photo-delivery token (other waves).
- Object-key generation for the new layout (`photos/{photoId}/{variant}.{ext}`) is not used by the route. The pipeline's extension table is checked against `storage/keys.ts` in the tests.
- No rate limit change, no migration, no infrastructure or OCI change.

## 9. Tests (backend, Vitest, real multipart HTTP through supertest and raw sockets; Multer is not mocked)

- `tests/imageProcessing.test.ts`: dimensions, formats, extensions, attention crop, orientation, EXIF/GPS/XMP/IPTC/ICC removal, CMYK, alpha, animated GIF, rejections (SVG, MIME mismatch, extensions, truncated, malformed, bombs, frame limit), polyglots, concurrency limiter, sharp settings.
- `tests/uploadValidation.test.ts`: every Multer limit, text parts, wrong field names, oversized headers, malformed multipart, aggregate `Content-Length` (over, invalid, conflicting, too small, too large, chunked valid, chunked junk, chunked oversize file, chunked too many files), content validation over HTTP, bytes actually uploaded, detected extension, client file name never leaking, temp-file cleanup.
- `tests/uploadSequential.test.ts`: one decode and one upload in flight at a time; all files validated before the first upload.
- `tests/envParsing.test.ts`: strict `MAX_UPLOAD_BYTES`.
- `tests/upload.test.ts`: existing upload tests updated to real generated images (JPEG, GIF and WebP fixtures must now decode); the former "text field only" case now expects `Invalid upload`.
