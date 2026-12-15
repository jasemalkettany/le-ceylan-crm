#!/bin/bash
# Phone alerts for the CRM (chat messages, @mentions, new tasks), also when the CRM is closed. Run in Google Cloud Shell:
#   bash <(curl -sSL https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions/push_setup.sh)
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main
gcloud config set project $P >/dev/null 2>&1
mkdir -p ~/lcpush && cd ~/lcpush
for f in package.json index.js emails.js whatsapp.js claude.js mail_ai.js publish_rules.py; do curl -sSL -o $f "$B/functions/$f?$(date +%s)"; done
curl -sSL -o firestore.rules "$B/firestore.rules?$(date +%s)"
NUM=$(gcloud projects describe $P --format='value(projectNumber)'); SA="${NUM}-compute@developer.gserviceaccount.com"
LOC=$(gcloud firestore databases describe --database='(default)' --project $P --format='value(locationId)')
echo "1/4 Switching on Google's push service…"
gcloud services enable fcm.googleapis.com firebasecloudmessaging.googleapis.com --project $P >/dev/null
gcloud projects add-iam-policy-binding $P --member=serviceAccount:$SA --role=roles/firebasecloudmessaging.admin --condition=None --format=none
echo "2/4 Chat alerts (3-5 minutes)…"
gcloud functions deploy chatPush --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=chatPush \
  --trigger-location=$LOC --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters="database=(default)" \
  --trigger-event-filters-path-pattern="document=channels/{cid}/messages/{mid}" --trigger-service-account=$SA --memory=256Mi --timeout=60s --project $P --quiet >/dev/null
echo "3/4 Task alerts (3-5 minutes)…"
gcloud functions deploy taskPush --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=taskPush \
  --trigger-location=$LOC --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters="database=(default)" \
  --trigger-event-filters-path-pattern="document=tasks/{id}" --trigger-service-account=$SA --memory=256Mi --timeout=60s --project $P --quiet >/dev/null
echo "4/4 Database rules…"
python3 publish_rules.py firestore.rules >/dev/null
echo "DONE"
