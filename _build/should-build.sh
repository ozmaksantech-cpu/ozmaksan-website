#!/usr/bin/env bash
# Netlify "ignore" betiği.  Çıkış 0 = build ATLA (kredi harcanmaz)  ·  Çıkış 1 = build AL.
#
# Kural: Yalnızca push'un SON commit'i (HEAD) site koduna dokunuyorsa build alınır.
#  - Yönetim paneli (Decap CMS) kayıtları yalnızca content/ ve assets/ altındaki medyayı değiştirir → build YOK.
#  - GitHub Action'ın "chore: refresh content catalog + translation cache" commit'i de yalnızca content/ → build YOK.
#  - Panelden yapılan değişiklikler siteye ozmaksan-live-content.js ile GitHub'dan canlı yansır (yeni ürün/haber dahil).
#
# Eskiden son *başarılı* build ile karşılaştırılıyordu: kod içeren bir push yayına çıkamayınca (ör. kredi limiti)
# sonraki HER panel kaydı o eski kod farkını görüp build başlatıyor ve kredi harcıyordu. Artık yalnızca HEAD'e bakılır.
# Kod yayını: commit mesajına [netlify build] yazmak her durumda build aldırır.
set -u
REF="${COMMIT_REF:-HEAD}"

if git log -1 --pretty=%B "$REF" 2>/dev/null | grep -qi "\[netlify build\]"; then
  echo "Building: forced by [netlify build] in commit message"
  exit 1
fi

# Aralık 2026: site Cloudflare Pages'e taşındı (UCRETSIZ-SISTEM.md). Netlify hiçbir push'ta kendiliğinden build almaz;
# böylece Netlify kredisi harcanmaz. Netlify'da yeniden yayın gerekirse commit mesajına [netlify build] yazın.
if [ "${NETLIFY_AUTO_BUILD:-0}" != "1" ]; then
  echo "Skipping build: site is hosted on Cloudflare Pages (force with [netlify build])"
  exit 0
fi

# Önceki commit yoksa (ilk commit / sığ klon) karar verilemez → güvenli taraf: build
if ! git rev-parse -q --verify "${REF}^" >/dev/null 2>&1; then
  echo "Building: parent commit not available"
  exit 1
fi

# Dikkat: kısa biçim ':!_build/...' git'te HATA verir ('_' "pathspec magic" sayılır: Unimplemented pathspec magic '_').
# Eski betik bu yüzden her commit'te hata alıp "build" diyordu → her panel kaydı kredi yiyordu. Uzun biçim :(exclude) kullanılır.
changed="$(git diff --name-only "${REF}^" "$REF" -- . \
  ':(exclude)content/**' \
  ':(exclude)assets/products/**' \
  ':(exclude)assets/news/**' \
  ':(exclude)assets/catalogs/**' \
  ':(exclude)assets/uploads/**' \
  ':(exclude)assets/media/**' \
  ':(exclude)_build/translate.mjs' \
  ':(exclude)_build/term-fixes.mjs' \
  ':(exclude).github/**' \
  ':(exclude)*.md')" || { echo "Building: git diff failed"; exit 1; }

if [ -z "$changed" ]; then
  echo "Skipping build: last commit only changed CMS content/media (live via ozmaksan-live-content.js)"
  exit 0
fi
echo "Building: last commit changed site code:"
printf '%s\n' "$changed" | head -20
exit 1
