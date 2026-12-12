# Play offline

Open the production game over HTTPS or on localhost in a regular browser tab. Open **Pause** and wait for **Ready for offline play** before disconnecting. The equivalent developer console check is `window.astraOffline === "ready"`. You can then close the tab and reopen the same address in the same browser profile. The directory URL, `index.html`, and options such as `?quality=air` and `?view=pier` share one local copy. Use an ordinary navigation or reload. A forced reload can bypass the service worker.

The game starts while the pack downloads. A status of `installing` means the check is still running. With `failed` or `unsupported`, online play can continue. Check site storage permissions, available space and network access, then reload online. Browsers can evict stored files or clear them when leaving private browsing. Reopen online to restore the pack.

## Test a production build locally

1. Run `npm run build` and `npm run serve`. Keep this origin separate from Vite development on port 5173. Development reports `development` and skips registration.
2. Open `http://127.0.0.1:4173/`, wait for `ready`, and drive. Stop the server, close the tab and reopen `http://127.0.0.1:4173/?quality=air` in the same profile. Check movement, entering a car, driving, audio and changing graphics quality.
3. Restart the server on the same port. To test an upgrade, deploy a changed build and revisit the game online. The browser may serve the previous build while it downloads the update. Once the new worker is waiting, close all game tabs and reopen. Compare the `astra-build` meta tag in the page head before and after.

## Hosting

The included Node server serves the game at the origin root. It listens on `127.0.0.1:4173` by default. Set `HOST` and `PORT` to change the listener. For an HTTPS reverse proxy, use an address reachable by the proxy and keep the public origin stable. The server snapshots `dist/index.html`, `dist/sw.js` and `dist/assets/` in memory at startup and prepares Brotli and gzip variants for text and WebAssembly. Restart after each build. The page and worker revalidate with ETags. Hashed assets are immutable for a year.

### Rehearse an update and rollback

Keep a complete copy of the last working `dist/` in a separate directory such as `dist-previous/` **before** rebuilding. After the new build completes, start the server with the older assets available to open tabs.

```sh
PREVIOUS_DIST_DIR=dist-previous npm run serve
```

To roll back, stop the server and restart it on the same origin with the two directories reversed.

```sh
DIST_DIR=dist-previous PREVIOUS_DIST_DIR=dist npm run serve
```

Only missing Vite assets with hashed filenames come from the secondary directory. The selected release always supplies the page and service worker together. The browser installs a rollback like any other update, so follow step 3 above to verify the change.

### Other static hosts

Publish the contents of `dist/` together at a dedicated directory URL ending in a slash. Keep `sw.js` and `index.html` revalidatable. Serve the emitted files unchanged with their proper MIME types. HTTP compression is fine. Rewriting HTML, injecting scripts, or returning an HTML fallback for missing chunks will fail integrity checks. Preserve prior hashed assets during rollout for tabs that need to recover missing files.

The production build generates a content ID and a service worker with SHA-256 digests for the page and Vite bundle, including lazy imports. Import new runtime assets through Vite so they join the pack. Files copied directly from `public/`, source maps and external requests are outside this list. The worker checks the pack on each launch. An interrupted installation leaves the current build active. Each completed update removes older packs for its own scope after old tabs close.
