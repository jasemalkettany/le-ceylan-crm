#!/bin/bash
# Installs the agent sign-up / welcome / password email service. Run in Google Cloud Shell:
#   bash <(curl -sSL https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions/agent_auth_setup.sh)
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions
gcloud config set project $P >/dev/null 2>&1
mkdir -p ~/lcauth && cd ~/lcauth
for f in package.json index.js emails.js; do curl -sSL -o $f "$B/$f?$(date +%s)"; done
echo "Installing the email service (3-5 minutes)…"
gcloud functions deploy agentAuth --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=agentAuth --trigger-http --allow-unauthenticated \
  --set-secrets=LC_SMTP_PASS=LC_SMTP_PASS:latest --memory=256Mi --timeout=60s --project $P --quiet >/dev/null
echo "Checking…"; curl -s -X POST "https://$R-$P.cloudfunctions.net/agentAuth" -H 'Content-Type: application/json' -d '{"a":"check","token":"x"}'; echo
echo 'DONE. If you see {"error":"expired"} above, it works. You can close this window.'
