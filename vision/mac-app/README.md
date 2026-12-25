# Mac Mirror

Shows a Mac's screen inside oVision UnPro and lets the headset click, scroll and type on it. The setup page is `index.html` (short address: oddly-inc.com/mac).

- `install.sh` builds the app on the Mac from `src/` and opens it. Nothing prebuilt is downloaded.
- `src/Wire.swift` is the pairing and encryption, matched by `../mac-worker.js`. Change both together.
- `src/Socket.swift` is the small WebSocket server. It answers only home addresses and only the oddly-inc.com pages.
- `src/Session.swift` decides who may connect. `Screen.swift` captures and encodes, `Hands.swift` clicks and types, `main.swift` is the window and the Stop banner.
- `../mac.js` is the headset's half: the window, the popup above the Mac, and pinches turned into clicks.

Never put a pairing code, a key or a computer's name in this folder.
