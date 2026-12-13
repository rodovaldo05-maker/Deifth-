#!/usr/bin/env bash
# Gera o APK Android do ROBÓTICO sem Gradle, usando só as ferramentas do SDK: aapt2, javac, d8, zipalign e apksigner.
# Uso: tools/build_apk.sh [saida.apk]
# Requisitos: JDK 17+, Android SDK com platforms;android-34 e build-tools;35.0.0 (ANDROID_HOME, padrão /opt/android-sdk), python3 com Pillow.
# O jogo (index.html, css, js, assets, vendor) vai em assets/www e é servido pela WebView em https://robotico.app/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AND="$ROOT/android"
SDK="${ANDROID_HOME:-/opt/android-sdk}"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-34/android.jar"
OUT="${1:-$AND/build/robotico.apk}"
B="$AND/build"
[ -x "$BT/aapt2" ] && [ -f "$JAR" ] || { echo "SDK Android não encontrado em $SDK (precisa de platforms;android-34 e build-tools;35.0.0)"; exit 1; }

rm -rf "$B/res" "$B/assets" "$B/gen" "$B/classes" "$B/dex" "$B"/*.apk "$B/compiled.zip"
mkdir -p "$B/res" "$B/assets/www" "$B/gen" "$B/classes" "$B/dex"

# 1) jogo -> assets/www (somente o que roda; referências, docs e ferramentas ficam de fora)
for d in index.html css js assets vendor; do cp -a "$ROOT/$d" "$B/assets/www/"; done

# 2) recursos + ícones (retrato do Vanguard recortado em quadrado)
cp -a "$AND/res/." "$B/res/"
python3 -I - "$ROOT/assets/retratos/vanguard.webp" "$B/res" <<'PY'
import sys, os
from PIL import Image
src, res = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA')
w, h = im.size; s = min(w, h)
im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
for name, px in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    d = os.path.join(res, 'mipmap-' + name); os.makedirs(d, exist_ok=True)
    bg = Image.new('RGBA', (px, px), (10, 10, 12, 255))
    bg.alpha_composite(im.resize((px, px), Image.LANCZOS))
    bg.convert('RGB').save(os.path.join(d, 'ic_launcher.png'))
PY

# 3) versão: nº de commits (versionCode) e hash curto (versionName)
VC=$(git -C "$ROOT" rev-list --count HEAD 2>/dev/null || echo 1)
VN="1.0.$VC-$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo dev)"

"$BT/aapt2" compile --dir "$B/res" -o "$B/compiled.zip"
"$BT/aapt2" link -o "$B/base.apk" -I "$JAR" --manifest "$AND/AndroidManifest.xml" \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$VC" --version-name "$VN" \
  --java "$B/gen" -A "$B/assets" "$B/compiled.zip"

# 4) código Java -> dex
javac -g -nowarn --release 11 -cp "$JAR" -d "$B/classes" $(find "$AND/src" "$B/gen" -name '*.java') 2>&1 | grep -v "^warning\|^Note\|^1 warning" || true
"$BT/d8" --lib "$JAR" --min-api 24 --release --output "$B/dex" $(find "$B/classes" -name '*.class')
python3 -I - "$B/base.apk" "$B/dex/classes.dex" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'a', zipfile.ZIP_DEFLATED) as z: z.write(sys.argv[2], 'classes.dex')
PY

# 5) alinhamento e assinatura (chave de depuração local android/debug.keystore, senha "android"; fora do git)
KS="$AND/debug.keystore"
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias robotico \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=ROBOTICO Debug, O=ROBOTICO, C=BR" >/dev/null 2>&1
"$BT/zipalign" -f -p 4 "$B/base.apk" "$B/aligned.apk"
mkdir -p "$(dirname "$OUT")"
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --ks-key-alias robotico --out "$OUT" "$B/aligned.apk"
"$BT/apksigner" verify "$OUT"
echo "APK: $OUT ($(du -h "$OUT" | cut -f1)) versão $VN"
