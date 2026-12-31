# oCall Helper for oVision

A small Android app that lets oVision make calls and send texts.

**Why it exists:** a web page can't call or text by itself. The most it may do is open the phone's own app, and that leaves the headset view. This app does the calling and texting, and oVision asks it to, from Chrome on the same phone.

**Who can use it:** only oVision on the same phone. The app listens on 127.0.0.1, turns away every page that isn't on oddly-inc.com, and asks for a secret that it gives oVision when you tap **Open oVision**. **Disconnect every oVision** makes a new secret.

**What it may do**, each one optional:

| Allowed | For |
| --- | --- |
| Phone, Contacts | Placing, answering and ending calls, and "call Mom" |
| SMS (sending only) | Sending texts. It never asks to read the phone's texts |
| Notification access | New texts, and who's calling. It looks at the texting app and the call app only |
| Display over other apps | Coming back to oVision after the phone's call screen has covered it |

Names, numbers and texts are only in memory. Nothing is saved, logged or sent anywhere else. It won't dial codes with `*` or `#`. Emergency numbers go to the phone's own call app, because Android doesn't let other apps call them. It sends at most 8 texts a minute and 60 an hour.

| Folder | What's in it |
| --- | --- |
| `src` | `Hub` does the calling and texting, `Server` is the line to oVision, `Ears` hears new texts and callers, `OnService` keeps it on, `MainActivity` is the screen |
| `test` | `AppTest` runs the app in Robolectric, with made-up people and a pretend phone line |

The page's half is `../ocall.js`.

Build it with `build.sh`. Keep the signing key out of this folder. The site does not publish this folder (see `.vercelignore`); the finished app is `../oCall-Helper-<version>.apk`, which oVision links to (`#callGet` on the start page).
