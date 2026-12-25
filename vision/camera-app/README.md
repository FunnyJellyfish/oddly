# USB Cam for oVision

A small Android app that lets oVision use a camera plugged into the phone.

**Why it exists:** Chrome on some phones, Pixels among them, can't see a USB camera, so a web page alone can't show it. This app reads the camera over USB and hands the picture to oVision in Chrome. Voice, hand tracking, the AI helpers and Upload keep working, because oVision still runs in Chrome.

**Who can see the picture:** only oVision on the same phone. The app listens on 127.0.0.1, turns away every page that isn't on oddly-inc.com, and asks for a secret that it gives oVision when you tap **Open oVision**. Nothing is saved or sent anywhere.

| Folder | What's in it |
| --- | --- |
| `src` | The app: `Cam` runs a camera, `Uvc` reads what it can do, `Server` hands out pictures, `CamService` keeps it on, `MainActivity` is the screen |
| `native` | The USB part, in C, straight to the kernel (Java on Android can't do the kind of transfer webcams use) |
| `test` | A pretend USB camera and the checks: `sim.sh` builds it, `wire.mjs` runs the checks, `fuzz.c` feeds the USB part nonsense |

The page's half is `USBCAM` in `../ovision.html`, and `../usbcam-worker.js`.

Build it with `build.sh`. Keep the signing key out of this folder. The site does not publish this folder (see `.vercelignore`); the finished app is `../USB-Cam-<version>.apk`, which oVision links to (`#usbGet` on the start page).
