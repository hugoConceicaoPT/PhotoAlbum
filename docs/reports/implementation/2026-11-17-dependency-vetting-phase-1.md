> **Moved 2026-12-10.** Original location: `docs/dependency-vetting-phase1.md`. The content below this notice is unchanged, including file paths that were valid when it was written (old-to-new path map: [reports README](../README.md)). 

# Dependency vetting, Phase 1 Wave 1a (2026-11-17)

Scope: `sharp` (decision 3) and the OCI SDK for Node.js (decision 4). Sources: npm registry metadata
(`npm view`), the registry bulk advisory endpoint, `npm install --package-lock-only` plus `npm audit` in empty
scratch directories, `npm audit` in `backend/`, and the contents of the published `oci-common` tarball (read, not run).
Facts below were observed on 2026-11-17; "not verified" items are called out.

## Summary

| Package | Version | Decision | Installed in `backend/`? |
|---|---|---|---|
| `sharp` | 0.35.5 | Vetting clean. Installed with plain `npm install sharp`. | **Yes** (`dependencies`, `^0.35.5`) |
| `oci-objectstorage` + `oci-common` | 2.145.0 recommended (latest 2.147.0) | Vetting clean. Installed in Wave 2a. | **Yes (Wave 2a), exact `2.145.0`, see section 2.1** |

## 1. sharp

### Version, compatibility, maintenance
- Latest and installed: **0.35.5** (published 2026-09-27; `latest` dist-tag; a 0.35.5-rc.1 is the `next` tag). Releases in 2026: 0.35.2 (Jun 19), 0.35.3 (Jul 1), 0.35.4 (Aug 26), 0.35.5 (Sep 27): actively maintained, regular releases. Not deprecated. Repository: `lovell/sharp`. Version is more than seven weeks old.
- Engines: `node >=20.9.0`. Local Node is v22.19.0 (backend has no `engines` field in `package.json`; `@types/node` is `^24`). Compatible.
- Runtime dependencies: `@img/colour` (MIT), `detect-libc` (Apache-2.0), `semver` (ISC). 29 packages were added in total, almost all of them optional per-platform packages of which only the one matching the host is installed.
- Install scripts: `sharp` 0.35.5 declares none (prebuilt binaries come from the optional `@img/*` packages; no node-gyp or download at install time). The only packages with install scripts in the lockfile are `esbuild` and `fsevents`, which were already present.

### Advisories
- Registry bulk advisory query for sharp 0.35.5, `@img/*` platform packages, `@img/colour`, `detect-libc` and `semver`: no advisories.
- `npm audit` on a scratch lock containing only `sharp@0.35.5`: 0 vulnerabilities.
- `npm audit` in `backend/` after install: 21 total (1 low, 2 moderate, 17 high, 1 critical); the same audit on the pre-install lockfile gave the identical 21, and none are in the sharp dependency tree. Runtime-only (`--omit=dev`): 3 (`lodash` via `cloudinary`, `path-to-regexp`, `proxy-addr`), the known Phase 0 item M2, unchanged and not caused by this work. The count rose from 11 (Phase 0) to 21 because the advisory database changed. 18 of the 21 are development-tooling only (typescript-eslint tree, vitest/vite/picomatch chain, brace-expansion, minimatch, js-yaml, flatted, ajv, diff, @humanfs/node); only lodash, path-to-regexp and proxy-addr are runtime-relevant. Do not apply the automatic fix for the vitest chain: it is a major downgrade (vitest 3.1.4).

### Exact packages and licenses
| Package | License |
|---|---|
| `sharp` | Apache-2.0 |
| `@img/sharp-<platform>` (linux-x64, linux-arm64, linux-arm, linuxmusl-x64, linuxmusl-arm64, darwin-*, ppc64, riscv64, s390x, ...) | Apache-2.0 |
| `@img/sharp-win32-x64`, `-win32-arm64`, `-win32-ia32` (libvips bundled inside) | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-wasm32` | Apache-2.0 AND LGPL-3.0-or-later AND MIT |
| `@img/sharp-libvips-<platform>` 1.3.4 (linux and darwin) | LGPL-3.0-or-later |
| `@img/colour` 1.1.0, `@emnapi/runtime` 1.11.3 (optional) | MIT |
| `semver` 7.8.6 | ISC |

Third-party libraries inside the libvips packages (from the package README, 1.3.4): LGPLv3 (libvips, glib, pango, fribidi, libexif, libheif, librsvg, proxy-libintl); MIT (cgif, expat, harfbuzz, lcms, libffi, libnsgif, libultrahdr, libxml2, pixman); BSD or BSD-like (aom with the AOMedia Patent License 1.0, fontconfig, freetype, highway, libarchive, libimagequant, libpng, libtiff, libwebp, mozjpeg with zlib/IJG/BSD-3, zlib-ng); MPL 1.1 (cairo). LGPLv3 use is under the "any later version" clause.

### Notice and redistribution obligations (record; legal interpretation is the owner's)
- The libvips binaries are **dynamically linked shared libraries loaded from `node_modules`** (not statically linked into application code), which is the arrangement the LGPL permits for combining with non-LGPL code.
- If a container image or other artifact **redistributes** `node_modules` including the `@img/sharp-libvips-*` (or win32 `@img/sharp-win32-*`) packages, the artifact must carry their license texts and the LGPL notices (the packages include them; keep `node_modules/@img/*/LICENSE` and the README license table in the image, and do not strip them), and the user must remain able to replace the LGPL libraries. Do not statically bundle or minify the native libraries into a single binary.
- The application itself (`ISC` per `package.json`) is not required to be relicensed under LGPL by dynamic use of these libraries; this is the usual reading, not legal advice.
- `@img/sharp-wasm32` embeds LGPL code statically. This matters only if that variant is ever shipped; the Linux target uses the separate shared libvips packages. Not legal advice; the owner confirms obligations.
- AOM carries a patent license grant; libheif is included but the prebuilt packages do not ship an HEVC decoder (not needed: the approved input formats are JPG, PNG, WebP and GIF).
- Suggested for Wave 3/owner: add a third-party notices file (generated from the installed license metadata) to whatever artifact is eventually shipped. Production image content is the owner's responsibility.

### Platform availability (target OKE Ampere = linux/arm64)
- `@img/sharp-linux-arm64` and `@img/sharp-libvips-linux-arm64` (glibc), and `@img/sharp-linuxmusl-arm64` and `@img/sharp-libvips-linuxmusl-arm64` (Alpine/musl) exist at 0.35.5 / 1.3.4 and are present in the lockfile as optional packages. linux-x64 and musl-x64 are also present.
- Not verified here: actually running sharp on linux/arm64 (no ARM64 host or emulation was used). Installation on the production platform must resolve the matching optional package (npm installs by host `os`, `cpu`, `libc`; a lockfile created on Windows still lists them, as seen here, so `npm ci` on ARM64 Linux is expected to work, but that is not tested).

### Lockfile impact (reviewed against a backup taken before the install)
- `package.json`: the sharp increment is one line, `"sharp": "^0.35.5"` in `dependencies`. Versus HEAD the file also differs by the devDependencies `@eslint/js`, `globals` and `typescript-eslint` and the scripts `migrate` and `test:integration` (earlier waves).
- `package-lock.json`: 29 packages added, 0 removed, 1 unrelated version change: `semver` 7.7.3 to 7.8.6. Cause: `sharp@0.35.5` requires `semver@^7.8.5`; the other dependents (`@typescript-eslint/*`, `nodemon`, `simple-update-notifier`) accept `^7.5.3`/`^7.7.3`, so one hoisted `semver` satisfies all. A patch/minor within the existing ranges; judged acceptable (reverting would break sharp's range).

### Verification actually executed
- `require('sharp')` loads on this machine (Windows x64, Node v22.19.0); a generated 64x48 PNG was resized to 32x32 and re-encoded to WebP (output format `webp`, 32x32). No real photo was used.
- Bundled libvips: **8.18.7** (sharp.versions also lists libwebp 1.6.0, libpng 1.6.58, mozjpeg 0826579, heif 1.23.5, lcms 2.19.1, zlib-ng 2.3.3, glib 2.90.0).
- `npx tsc --noEmit` exit 0; `npx eslint .` 0 errors, 1 pre-existing warning (`routes/userRoute.ts`); `npx vitest run` 15 files / 312 tests passed.
- Not yet used by any application code (the pipeline is Wave 3). Resource limits (`limitInputPixels`, concurrency) are Wave 3 work.

### Recommendation
Keep `sharp@^0.35.5`. In Wave 3 set explicit `limitInputPixels` (40 MP per decision 7), `sharp.concurrency`/sequential processing, and `failOn` strictness. Re-run `npm audit` when upgrading. Add the notices file before any redistribution.

## 2. OCI SDK for Node.js

### 2.1 Installed in Wave 2a (2026-11-17) and independently re-verified
`oci-objectstorage` and `oci-common` are INSTALLED at exact `2.145.0` (pinned without a caret in `backend/package.json`; plain `npm install`, no `--force`). The findings below supersede the "not installed" and "not verified" statements in the rest of this section. Real OCI behavior is still untested.
- Lockfile diff (scripted before/after comparison): 45 packages added, 0 removed, 0 version changes (the scratch resolution counted about 51; the rest were already present). Every added package resolves to `registry.npmjs.org` and has an integrity hash.
- Install scripts: none among the 45 added packages (`hasInstallScript` absent).
- Licenses: SDK packages `(UPL-1.0 OR Apache-2.0)`; the rest MIT, BSD-2/3-Clause, Apache-2.0, `(AFL-2.1 OR BSD-3-Clause)` and Unlicense; no GPL or LGPL.
- Types: no nested `@types/node` 26. `npm ls @types/node` shows the SDK's `@types/*` packages deduped onto the backend's 24.5.2, and `tsc --noEmit` passes.
- Node: importing both packages under Node v22.19.0 (ESM) works.
- `npm audit`: unchanged at 21 (1 low, 2 moderate, 17 high, 1 critical); runtime-only (`--omit=dev`) still the same 3 (`lodash`, `path-to-regexp`, `proxy-addr`). No new advisories, none in the OCI tree.
- Usage: only through `backend/storage/ociClient.ts` (lazy import) behind the `PhotoStorage` interface; see `docs/api/storage-abstraction.md`.

### Packages needed
- `oci-objectstorage` (Object Storage client) and `oci-common` (authentication providers, including **OKE workload identity**). Both are published together at the same version. Do **not** use the `oci-sdk` meta-package: it depends on roughly 190 service packages.
- Workload identity support confirmed by reading the published `oci-common@2.145.0` tarball (not executed): `OkeWorkloadIdentityAuthenticationDetailsProvider` (with a builder taking custom service-account cert and token paths, and using `KUBERNETES_SERVICE_HOST` and `KUBERNETES_SERVICE_PORT_PROXYMUX`), plus `ResourcePrincipal`, `InstancePrincipals` and config-file providers for local development. No extra package is needed for workload identity. Whether the target cluster is configured for it is the infrastructure owner's concern (not verified).

### Version, compatibility, maintenance
- Latest 2.147.0 (published 2026-11-17, a few hours before this check). Weekly releases: 2.141.0 (Sep 15), 2.142.0 (Sep 22), 2.143.0 (Oct 13), 2.144.0 (Oct 20), 2.145.0 (Nov 3), 2.146.0 (Nov 10), 2.147.0 (Nov 17). Maintained by Oracle (`oracle/oci-typescript-sdk`). Not deprecated.
- Recommended pin: **2.145.0** (about two weeks old at the time of this check) rather than the same-day release; moving to a newer patch is a routine bump, to be decided in Wave 2a.
- Engines: none declared for `oci-objectstorage` or `oci-common`; no peer dependencies. Node 22 compatibility is not declared by the package and has **not been exercised** (nothing was installed or run).
- Direct runtime dependencies of `oci-common`: `uuid` 11.1.1, `jssha` 3.3.1, `sshpk` 1.18.0, `opossum` 5.0.1, `node-fetch` 2.7.0, `es6-promise`, `jsonwebtoken` 9.0.3, `http-signature` 1.3.1, `isomorphic-fetch` 3.0.0, and `@types/*` packages (shipped as runtime dependencies). `oci-objectstorage` adds `opossum` and `await-semaphore`.
- Transitive size: a lockfile-only resolution of `oci-objectstorage@2.145.0` + `oci-common@2.145.0` gives **51 packages** (12 of them are `@types/*`/`undici-types`); `oci-objectstorage` unpacked 1.3 MB, `oci-common` 0.56 MB. Notable: it pulls `@types/node` 26 (nested) via `@types/opossum`, which may need checking against the backend's `@types/node` 24 in `tsc`.
- Older libraries in the tree: `http-signature` 1.3.1 and `sshpk` 1.18.0 (with `jsprim`, `tweetnacl` 0.14, `jsbn`, `ecc-jsbn`) and `node-fetch` 2.x (CommonJS, `punycode` deprecation warnings possible on newer Node). These are the SDK's own choices; they cannot be changed without an override, which should not be used.

### Advisories
- Registry bulk advisory query for the SDK versions checked: no advisories returned (the first query used guessed version numbers that do not exist, so the authoritative result is the audit below).
- `npm audit` on a scratch lockfile for `oci-objectstorage@2.145.0` + `oci-common@2.145.0` (51 packages): **0 vulnerabilities**.

### Licenses
- `oci-objectstorage`, `oci-common`: dual **(UPL-1.0 OR Apache-2.0)**; either may be chosen (Apache-2.0 matches the rest of the project's notices).
- Transitive: MIT (most), BSD-3-Clause (`jssha`, `bcrypt-pbkdf`, `buffer-equal-constant-time`), BSD-2-Clause (`webidl-conversions`), Apache-2.0 (`opossum`, `ecdsa-sig-formatter`), ISC (`semver`), `json-schema` 0.4.0 `(AFL-2.1 OR BSD-3-Clause)`, `tweetnacl` Unlicense. No GPL or LGPL in the tree. Notices must be preserved on redistribution.

### Install scripts
- Not observed in the scratch lockfile resolution for the two packages (checked with `--ignore-scripts`; the lock's `hasInstallScript` flags were not separately enumerated for this tree: **not fully verified**).

### Recommendation for Wave 2a
Use `oci-objectstorage` and `oci-common` pinned to an exact, at least two-week-old version (2.145.0 per this check), behind the storage interface, with the in-memory adapter as default. Authentication: workload identity in OKE when the owner confirms it; config-file or resource-principal only for local use with owner-supplied values, never committed. Add the packages in Wave 2a with a plain `npm install`, review the lockfile diff for scope (expect about 50 added packages), re-run `npm audit`, and check `tsc` for `@types/node` conflicts. Real OCI behavior remains untested until the owner supplies namespace, bucket, region, identity and IAM permissions (decision 4); none are assumed here.
