# Play offline

Open the production game over HTTPS or on localhost in a regular browser tab. Open **Pause** and wait for **Ready for offline play** before disconnecting. The equivalent developer console check is `window.astraOffline === "ready"`. You can then close the tab and reopen the same address in the same browser profile. The directory URL, `index.html`, and options such as `?quality=air` and `?view=pier` share one local copy. Use an ordinary navigation or reload. A forced reload can bypass the service worker.

The game starts while the pack downloads. The three radio tracks and the *Last Ferry* score are separate, versioned MP3s in the web pack. The standalone HTML file embeds them so it can play them without a connection. A status of `installing` means the check is still running. With `failed` or `unsupported`, online play can continue. Check site storage permissions, available space and network access, then reload online. Browsers can evict stored files or clear them when leaving private browsing. Reopen online to restore the pack.

If a first visit is interrupted before the game script loads, reconnect and choose **Try again** on the launch screen. This reloads the same address and leaves manual saves in place.

## Update during play

The hosted game checks for changes at launch, when the tab regains focus or reconnects, and every five minutes while visible. An update appears in **Pause** once the browser has installed the new pack. Choose **Update game** and then **Restart and update**, or select **Later** to keep playing. Finish entering or leaving a vehicle before restarting. The game keeps a one-use copy of your position and cars in tab storage for up to three minutes. You resume at rest with the manual save untouched. Save manually before closing the tab. A confirmed restart reloads only that tab. Other tabs keep running their current game until you restart them or close them.

The browser rechecks the downloaded files before switching. If any are missing and cannot be recovered, the current game stays open. Reconnect and retry. Closing all game tabs also lets a fully installed update take over for your next visit. Use this method once if you have an older version without the update option. The standalone HTML download is a fixed build and never checks for updates.

## Test a production build locally

### Check camera compatibility during rollback

Save on foot in first person while looking down at your shoes. Look up before choosing **Restart and update**. A release from before first person should keep your place and use its usual exterior camera. In a second tab, verify that the manual save still loads in that release. In the original tab, return to the current release within three minutes without moving or changing the view. You should be looking up again. Load the manual save to return to the original downward view.

New saves keep the original angle separately when it exceeds the range accepted by older releases. Opening a save never rewrites it. If you made a steep-angle save with an early first-person build, load it and save again in the current release before rolling back. Saving manually in an older release replaces the slot with the camera information that release supports.

### Check Juniper Ridge saves

1. Save near Russian Hill and try the same check at Juniper Waterworks. Use the procedure under **Rehearse an update and rollback** to switch to the 83-car release (`a8e6329`). Check the live restart in the original tab and **Load save** in a second tab on the same site.
2. The earlier game keeps shared locations and vehicle IDs. It uses a nearby sidewalk or a free curb inside its map for positions it cannot reach. If the car exists only in Juniper, you arrive on foot. No other car takes its ID.
3. Change the weather in the older game. Return through **Restart and update** in the original tab within three minutes. Check that the location and car return with the new weather. Repeat after walking a few steps. The two Juniper vehicles keep their bodywork and return to their parking locations when those spots are clear.
4. Load your manual save. It restores the original weather and full 85-car trip, even after closing the tab. Starting a fresh trip at Russian Hill in the older game discards the live Juniper history.
5. Park the Juniper roadster on Hyde, step away and switch to the older game. Walk or drive into the spot where the roadster was parked and return through **Restart and update**. You should keep your position or driver's seat. The roadster moves to a nearby clear spot. Check that you can move forward.

The current release writes the old and expanded trips together in one manual slot. **Save game** in the old version replaces that slot with an old-format save. Avoid saving over a Juniper trip there. If you used an earlier preview that only wrote 85 cars, load it and save once on this release before rolling back. A manual save is separate from the short-lived, single-use restart in each tab.

The original game drops extra fields on restart and advances its clock in 60 Hz steps. The one-use fallback starts half a millisecond off that sequence. On return the game counts completed steps from that point and restores the original clock plus those steps. A fresh start has its own clock, so the previous trip's vehicles stay out of the new game.

Loading a legacy save leaves the stored file alone. If a new wall, stoop or street fixture covers your old position, the game looks for the closest clear place with room to move. Run `node --test test/juniper-rollback.test.js` to exercise the captured 83-car browser save, the original reader, both traffic settings and the lower Hyde walking and driving checks.

### Test the offline pack

1. Run `npm run build` and `npm run serve`. Keep this origin separate from Vite development on port 5173. Development reports `development` and skips registration.
2. Open `http://127.0.0.1:4173/`, wait for `ready`, and drive. Stop the server, close the tab and reopen `http://127.0.0.1:4173/?quality=air` in the same profile. Check movement, entering a car, driving, audio and changing graphics quality.
3. Restart the server on the same port and open a second game tab. Leave both open, serve a changed build at that address and bring the first tab back into focus. Wait for `window.astraUpdateAvailable` to become true. Open **Pause**, decline the update once and verify you can resume.
4. Confirm the restart in the first tab. Compare the `astra-build` meta tag in each page head. The first tab should show the new build. The second should still play on the prior build, including while disconnected. Restart it separately when ready.

## Release packages

Run `npm ci`, `npm test` and `npm run release` in a clean checkout. Copy the existing build elsewhere first if you need to retain it for a rollback. The build replaces `dist/`.

- Extract `Grand-Theft-Astra-6.3.zip` on the player's computer and keep the two HTML files together. Open the game directly or launch a device test from the performance page.
- Extract `Grand-Theft-Astra-6.3-web.zip` to the root of the static site. It contains the entry page, its worker and exactly the assets in the worker manifest. Use the hosting and rollback procedure below to preserve previous assets during deployment.
- Keep `SHA256SUMS` with the two archives. On macOS run `shasum -a 256 -c SHA256SUMS` from the directory containing all three files to check for transfer errors. Obtain the checksums from a trusted source.

`npm run check-release` verifies the current files against the emitted worker and rebuilds both archives in memory. It checks the embedded game and the performance page, including its version. Run the [device checks](benchmark.md) separately for performance and browser compatibility.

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

Only missing Vite assets with hashed filenames come from the secondary directory. The selected release always supplies the page and service worker together. The browser installs a rollback like any other update, so follow steps 3 and 4 above to verify the change.

### Other static hosts

Publish the contents of `dist/` together at a dedicated directory URL ending in a slash. Keep `sw.js` and `index.html` revalidatable. Serve the emitted files unchanged with their proper MIME types. HTTP compression is fine. Rewriting HTML, injecting scripts, or returning an HTML fallback for missing chunks will fail integrity checks. Preserve prior hashed assets during rollout for tabs that need to recover missing files.

The production build generates a content ID and a service worker with SHA-256 digests for the page and Vite bundle, including lazy imports. Import new runtime assets through Vite so they join the pack. Files copied directly from `public/`, source maps and external requests are outside this list. The worker checks the pack on each launch. An interrupted installation leaves the current build active. Old packs stay available for other tabs' lazy imports. The worker cleans up its own older packs on a launch with no other controlled tabs or pending installs.
