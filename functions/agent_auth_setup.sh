#!/bin/bash
# Installs the agent sign-up / welcome / password email service. Run in Google Cloud Shell:
#   bash <(curl -sSL https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions/agent_auth_setup.sh)
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main
gcloud config set project $P >/dev/null 2>&1
mkdir -p ~/lcauth && cd ~/lcauth
for f in package.json index.js emails.js whatsapp.js claude.js mail_ai.js publish_rules.py; do curl -sSL -o $f "$B/functions/$f?$(date +%s)"; done
curl -sSL -o firestore.rules "$B/firestore.rules?$(date +%s)"
NUM=$(gcloud projects describe $P --format='value(projectNumber)'); SA="${NUM}-compute@developer.gserviceaccount.com"
LOC=$(gcloud firestore databases describe --database='(default)' --project $P --format='value(locationId)')
echo "1/2 Installing the email service (3-5 minutes)…"
gcloud functions deploy agentAuthQ --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=agentAuthQ \
  --trigger-location=$LOC --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters="database=(default)" \
  --trigger-event-filters-path-pattern="document=authReq/{id}" --trigger-service-account=$SA \
  --set-secrets=LC_SMTP_PASS=LC_SMTP_PASS:latest --memory=256Mi --timeout=60s --project $P --quiet >/dev/null
echo "2/2 Updating the database rules…"
python3 publish_rules.py firestore.rules >/dev/null
echo "DONE"
