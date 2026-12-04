#!/usr/bin/env bash
# Po zlyhaní skúša znova IBA zlyhané obchody: každých pár minút, kým neprejdú (najviac MAX_ATTEMPTS pokusov).
# Po každom kole sa úspešné dáta hneď uložia.
WAIT_SECONDS="${WAIT_SECONDS:-300}"
MAX_ATTEMPTS="${MAX_ATTEMPTS:-12}"
RUN="${RUN:-node scraper/src/run.mjs}"
SAVE="${SAVE:-bash scraper/save.sh}"

# Zlyhanie bez zoznamu obchodov (pád programu alebo chyba kontroly platnosti) sa opakovaním neopraví.
failed="$(cat "$FAILED_FILE" 2>/dev/null)"
if [ -z "$failed" ]; then echo "Žiadny konkrétny obchod na zopakovanie."; exit 1; fi

for attempt in $(seq 1 "$MAX_ATTEMPTS"); do
  echo "Čakám ${WAIT_SECONDS} s, potom pokus $attempt/$MAX_ATTEMPTS: $failed"
  sleep "$WAIT_SECONDS"
  still=""
  broken=0
  for store in $failed; do
    rm -f "$FAILED_FILE"
    $RUN --retry "$store"
    code=$?
    if [ ! -f "$FAILED_FILE" ] || [ -n "$(cat "$FAILED_FILE")" ]; then
      still="$still $store"
    elif [ $code -ne 0 ]; then
      broken=1
    fi
  done
  $SAVE || echo "Uloženie zlyhalo, skúsi sa po ďalšom pokuse."
  ${PUBLISH:-bash scraper/publish.sh} || echo "::warning::Nahratie na Cloudflare zlyhalo."
  failed="$(echo $still)"
  if [ -z "$failed" ]; then
    echo "Všetky zlyhané obchody sa podarilo načítať."
    exit $broken
  fi
done
echo "::error::Ani po $MAX_ATTEMPTS pokusoch sa nepodarilo načítať: $failed"
exit 1
