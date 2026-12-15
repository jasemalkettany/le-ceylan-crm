#!/bin/bash
# Rashid on WhatsApp: installs the server part (webhook, sending, AI replies, tests) and the database rules.
# Run in Google Cloud Shell (signed in as the CRM owner):
#   bash <(curl -sSL https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions/wa_setup.sh)
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main
gcloud config set project $P >/dev/null 2>&1
mkdir -p ~/lcwa && cd ~/lcwa
for f in package.json index.js emails.js whatsapp.js claude.js mail_ai.js publish_rules.py; do curl -sSL -o $f "$B/functions/$f?$(date +%s)"; done
curl -sSL -o firestore.rules "$B/firestore.rules?$(date +%s)"
NUM=$(gcloud projects describe $P --format='value(projectNumber)'); SA="${NUM}-compute@developer.gserviceaccount.com"
LOC=$(gcloud firestore databases describe --database='(default)' --project $P --format='value(locationId)')
EV="--trigger-location=$LOC --trigger-event-filters=database=(default) --trigger-service-account=$SA"
echo "1/6 WhatsApp webhook (3-5 minutes)…"
gcloud functions deploy waHook --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=waHook --trigger-http --no-allow-unauthenticated --memory=512Mi --timeout=60s --project $P --quiet >/dev/null
# Meta must reach the webhook: switch the invoker check off (allowed with the domain-restricted-sharing policy)
gcloud run services update wahook --region=$R --no-invoker-iam-check --project $P --quiet >/dev/null
URL=$(gcloud functions describe waHook --gen2 --region=$R --project $P --format='value(serviceConfig.uri)')
echo "2/6 Sending messages…"
gcloud functions deploy waOut --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=waOut $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.written" --trigger-event-filters-path-pattern="document=waConvs/{c}/msgs/{m}" --memory=512Mi --timeout=120s --project $P --quiet >/dev/null
echo "3/6 Rashid's replies…"
gcloud functions deploy waBrain --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=waBrain $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters-path-pattern="document=waConvs/{c}/msgs/{m}" --memory=512Mi --timeout=300s --project $P --quiet >/dev/null
echo "4/6 Tests from the CRM…"
gcloud functions deploy waTest --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=waTest $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters-path-pattern="document=waTests/{id}" --memory=256Mi --timeout=120s --project $P --quiet >/dev/null
echo "5/6 Database rules…"
python3 publish_rules.py firestore.rules >/dev/null
echo "6/6 Saving the webhook address in the CRM…"
T=$(gcloud auth print-access-token)
curl -s -X PATCH -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  "https://firestore.googleapis.com/v1/projects/$P/databases/(default)/documents/wa/settings?updateMask.fieldPaths=webhookUrl" \
  -d "{\"fields\":{\"webhookUrl\":{\"stringValue\":\"$URL\"}}}" >/dev/null
echo "Webhook check: $(curl -s -o /dev/null -w '%{http_code}' "$URL?hub.mode=subscribe&hub.verify_token=test&hub.challenge=1") (403 is right: the token is wrong on purpose)"
echo "DONE  Webhook address for Meta: $URL"
