#!/bin/bash
# Builds ocall-helper.apk without Android Studio.
#   ./build.sh <android.jar> <keystore> <out.apk> [resources.jar]      keystore password in KEY_PASS, key alias "ocall"
# Needs: a JDK and Debian's aapt, zipalign, apksigner and dalvik-exchange packages.
# <android.jar> can be Google's platform jar or Robolectric's "android-all". If aapt2 is too old to read its resources, give an older one (Android 14 or later) as [resources.jar].
# A keystore of "-" leaves the app unsigned. The keystore never belongs in this folder.
set -euo pipefail
unset JAVA_TOOL_OPTIONS
RES=$(realpath "${4:-$1}"); JAR=$(realpath "$1"); KEY=$([ "$2" = - ] && echo - || realpath "$2"); OUT=$(realpath -m "$3"); cd "$(dirname "$0")"; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
VERSION=$(sed -n 's/.*VERSION = "\([^"]*\)".*/\1/p' src/com/oddlyinc/ocall/BuildInfo.java); CODE=${CODE:-1}
mkdir -p "$W"/{gen,classes,apk}
aapt2 compile --dir res -o "$W/res.zip"
aapt2 link -o "$W/base.apk" -I "$RES" --manifest AndroidManifest.xml --java "$W/gen" --version-name "$VERSION" --version-code "$CODE" "$W/res.zip"
javac -nowarn --release 8 -Xlint:-options -cp "$JAR" -d "$W/classes" $(find src "$W/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=29 --output="$W/apk/classes.dex" "$W/classes"
cp "$W/base.apk" "$W/u.apk"; (cd "$W/apk" && zip -q -X ../u.apk classes.dex)
python3 - "$W/u.apk" "$W/a.apk" <<'P'
import sys, zipfile                                    # the same bytes every time; the resource table uncompressed on 4 bytes, as Android wants it
a = zipfile.ZipFile(sys.argv[1]); o = zipfile.ZipFile(sys.argv[2], 'w')
for i in a.infolist():
    z = zipfile.ZipInfo(i.filename, (2020, 1, 1, 0, 0, 0)); z.external_attr = 0o644 << 16
    raw = i.filename == 'resources.arsc'; z.compress_type = 0 if raw else 8
    if raw: at = o.fp.tell() + 30 + len(i.filename); pad = -at % 4; pad += 4 if 0 < pad < 4 else 0; z.extra = b'\x35\xd9' + (pad - 4).to_bytes(2, 'little') + b'\0'*(pad - 4) if pad else b''
    o.writestr(z, a.read(i))
o.close()
P
mkdir -p "$(dirname "$OUT")"; if [ "$KEY" = - ]; then cp "$W/a.apk" "$OUT"; zipalign -c 4 "$OUT"; sha256sum "$OUT"; exit; fi
apksigner sign --ks "$KEY" --ks-key-alias ocall --ks-pass env:KEY_PASS --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" "$W/a.apk"
rm -f "$OUT.idsig"; apksigner verify -v --print-certs "$OUT"; ls -la "$OUT"
