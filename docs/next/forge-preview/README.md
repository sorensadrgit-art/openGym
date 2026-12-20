# IronVane Forge preview

Open the public tour at `/forge/index.html` under the frontend base path. In a guest or signed-in session, choose IronVane Forge on Home or use `#/forge`. The public page is optional and does not replace the normal app entry.

[Mobile film](Forge-390.mp4) | [Desktop film](Forge-1440.mp4) | [Phone turn](Rack390.jpg) | [Desktop arrival](Arrival1440.jpg)

The recordings use a synthetic guest in Chrome with device emulation. The original procedural preview is archived below.

[Phone walkthrough](IronVane-Forge-Phone.mp4) · [Tour](tour-390.png) · [Narrow phone](Rep-Buddy-320.png) · [Tablet](Strength-768.png) · [Desktop](Gym-floor-1440.png)

## Scope

The scene buttons open the existing workout picker, plan, library, Rep Buddy, muscle map, optional gym check-in, stats, history and tools. There is no Coach station: the AI Coach is gone from the app, so /coach is not a route and a station pointing at it would be a dead end. Existing account gates and workout state remain in the app. Motion is disabled during active sessions in Forge. A tab remembers its selected station. The device remembers the motion switch. Browser reduced motion and data saver take precedence. No telemetry or new runtime services.

## Media

The film was generated with Higgsfield Seedance 2.6 using an owner-supplied camera reference. It is an approximation. The source upload and provider links are excluded. The local silent H.264 encodes are 1280x720 and 540x960 at 24 fps with keyframes at most four frames apart. The phone crop pans toward the rack and recenters on the overhead shot. Station WebPs are fallback frames.

Play tour runs the video on its native clock, varying playback speed for the move down the aisle, rack hold and crane shot. Scroll or swipe interrupts playback and seeks either way, and so does a wheel over the play button: the button's own press is the only input the playback excuses, and only while that press stays a press. A press that moves is a drag, and it pauses the playback like any other scroll. Left and right arrow keys step between scenes from the scroll destination, so a second press right after the first moves on instead of repeating the stop. A hash that names a scene lands on that scene: `#strength` opens the strength scene, not the section's old document position. Turning the phone changes the geometry under the flight, so the flight comes back to the scene the reader was on. The signs and section transforms use the same timeline, and a section link is only interactive once it can be seen. Reduced motion, failed media and unsupported inert controls retain normal page navigation, and the calls to action come back with them. Inside Forge, GSAP moves between stations and staggers controls. No backend changes.

Before wider distribution, confirm rights for the supplied reference and generated output. Review the crop and real-device decode performance.

## Verification and limits

The Forge Playwright spec covers station selection, six viewport sizes, axe on the explorer, workout picker, Rep Buddy routing, rotation, camera inactivity on the explorer, manual motion preference, missing media and reduced motion. Forward/reverse media time is asserted on Chromium with MP4 support. The public tour has its own checks in the same spec: an invisible link is not a target, the hash lands on its scene, the arrow keys step from the destination, the wheel over the play button pauses the playback, a drag that starts on the play button pauses it as well, a turn of the phone comes back to the same scene, and the ordinary page keeps its links and its paragraphs. Use FORGE_PROOF=1 for additional per-project screenshots. Run from frontend after staging media per the existing project instructions.

    npx vitest run --maxWorkers=8
    npm run build
    node scripts/check-bundle-budget.mjs
    npx vitest run scripts/check-bundle-syntax.test.mjs
    npx playwright test forge.e2e.mjs --workers=1

The browser runs emulate device dimensions. Physical phones and foldable hinges, production cache behavior, all locale translations, perceived motion quality on low-memory devices and sustained frame rate still require review. The public page uses English copy. Verify app deployment serves the standalone HTML and video byte ranges before enabling a marketing link.

## Rollback

Revert the isolated feature commit and rebuild. No migrations or server configuration are involved. The two local UI preferences can remain inert.