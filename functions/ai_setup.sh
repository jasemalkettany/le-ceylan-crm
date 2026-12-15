#!/bin/bash
# Claude AI for the CRM: updates Rashid (WhatsApp) to Claude and installs the AI email reader.
# Run in Google Cloud Shell (signed in as the CRM owner):
#   bash <(curl -sSL https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions/ai_setup.sh)
# The Claude API key is NOT typed here: paste it in the CRM under Admin → Rashid (AI) → Keys.
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main
gcloud config set project $P >/dev/null 2>&1
mkdir -p ~/lcai && cd ~/lcai
for f in package.json index.js emails.js whatsapp.js claude.js mail_ai.js publish_rules.py; do curl -sSL -o $f "$B/functions/$f?$(date +%s)"; done
curl -sSL -o firestore.rules "$B/firestore.rules?$(date +%s)"
NUM=$(gcloud projects describe $P --format='value(projectNumber)'); SA="${NUM}-compute@developer.gserviceaccount.com"
LOC=$(gcloud firestore databases describe --database='(default)' --project $P --format='value(locationId)')
EV="--trigger-location=$LOC --trigger-event-filters=database=(default) --trigger-service-account=$SA"
echo "1/4 Rashid replies with Claude (3-5 minutes)…"
gcloud functions deploy waBrain --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=waBrain $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters-path-pattern="document=waConvs/{c}/msgs/{m}" --memory=512Mi --timeout=300s --project $P --quiet >/dev/null
echo "2/4 Test button (2-3 minutes)…"
gcloud functions deploy waTest --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=waTest $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters-path-pattern="document=waTests/{id}" --memory=256Mi --timeout=120s --project $P --quiet >/dev/null
echo "3/4 AI email reader (3-5 minutes)…"
gcloud functions deploy mailRead --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=mailRead $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters-path-pattern="document=inbox/{id}" --memory=512Mi --timeout=180s --project $P --quiet >/dev/null
echo "4/4 Database rules…"
python3 publish_rules.py firestore.rules >/dev/null
echo "DONE. Paste the Claude API key in the CRM (Admin → Rashid (AI) → Keys), press Test Claude, then switch on Inbox → AI reader."
