#!/bin/bash
# Builds usb-cam.apk without Android Studio or the NDK.
#   ./build.sh <android.jar> <keystore> <out.apk> [resources.jar]      keystore password in KEY_PASS, key alias "usbcam"
# Needs: a JDK, clang + lld, and Debian's aapt, zipalign, apksigner and dalvik-exchange packages.
# <android.jar> can be Google's platform jar or Robolectric's "android-all". If aapt2 is too old to read its resources, give an older one as [resources.jar].
# A keystore of "-" leaves the app unsigned, for whoever holds the key to sign.
# The keystore never belongs in this folder.
set -euo pipefail
unset JAVA_TOOL_OPTIONS
RES=$(realpath "${4:-$1}"); JAR=$(realpath "$1"); KEY=$([ "$2" = - ] && echo - || realpath "$2"); OUT=$(realpath -m "$3"); cd "$(dirname "$0")"; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
VERSION=$(sed -n 's/.*VERSION = "\([^"]*\)".*/\1/p' src/com/oddlyinc/usbcam/BuildInfo.java); CODE=${CODE:-3}
JNI=$(dirname "$(readlink -f "$(command -v javac)")")/../include
mkdir -p "$W"/{gen,classes,apk/lib/arm64-v8a,fake}; touch "$W/fake/stdio.h"
clang --target=aarch64-linux-android29 -std=gnu11 -O2 -Wall -Wno-unused-parameter -ffreestanding -fPIC -fno-stack-protector -fvisibility=hidden -nostdinc -isystem "$(clang -print-resource-dir)/include" -isystem "$W/fake" -isystem "$JNI" -isystem "$JNI/linux" -isystem /usr/include -isystem "/usr/include/$(gcc -print-multiarch 2>/dev/null || echo x86_64-linux-gnu)" -c native/usb.c -o "$W/usb.o"
ld.lld -shared -soname libusbcam.so --no-undefined -z max-page-size=16384 -z relro -z now --hash-style=both --build-id=none -s "$W/usb.o" -o "$W/apk/lib/arm64-v8a/libusbcam.so"
aapt2 compile --dir res -o "$W/res.zip"
aapt2 link -o "$W/base.apk" -I "$RES" --manifest AndroidManifest.xml --java "$W/gen" --version-name "$VERSION" --version-code "$CODE" "$W/res.zip"
javac -nowarn --release 8 -Xlint:-options -cp "$JAR" -d "$W/classes" $(find src "$W/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=29 --output="$W/apk/classes.dex" "$W/classes"
cp "$W/base.apk" "$W/u.apk"; (cd "$W/apk" && zip -q -X ../u.apk classes.dex && zip -q -X -0 ../u.apk lib/arm64-v8a/libusbcam.so)
python3 - "$W/u.apk" "$W/a.apk" <<'P'
import sys, zipfile                                    # native code must start on a 16 KB line, everything else on 4 bytes
a = zipfile.ZipFile(sys.argv[1]); o = zipfile.ZipFile(sys.argv[2], 'w')
for i in a.infolist():
    z = zipfile.ZipInfo(i.filename, (2020, 1, 1, 0, 0, 0)); z.external_attr = 0o644 << 16
    raw = i.filename.endswith('.so') or i.filename == 'resources.arsc'; z.compress_type = 0 if raw else 8
    if raw: size = 16384 if i.filename.endswith('.so') else 4; at = o.fp.tell() + 30 + len(i.filename); pad = -at % size; pad += size if 0 < pad < 4 else 0; z.extra = b'\x35\xd9' + (pad - 4).to_bytes(2, 'little') + b'\0'*(pad - 4) if pad else b''
    o.writestr(z, a.read(i))
o.close()
P
mkdir -p "$(dirname "$OUT")"; if [ "$KEY" = - ]; then cp "$W/a.apk" "$OUT"; zipalign -c -P 16 4 "$OUT" 2>/dev/null || zipalign -c 4 "$OUT"; sha256sum "$OUT"; exit; fi
apksigner sign --ks "$KEY" --ks-key-alias usbcam --ks-pass env:KEY_PASS --alignment-preserved true --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" "$W/a.apk" 2>/dev/null || apksigner sign --ks "$KEY" --ks-key-alias usbcam --ks-pass env:KEY_PASS --v1-signing-enabled false --v2-signing-enabled true --out "$OUT" "$W/a.apk"
rm -f "$OUT.idsig"; apksigner verify -v --print-certs "$OUT"; ls -la "$OUT"
