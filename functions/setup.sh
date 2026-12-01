#!/bin/bash
# One-time setup of the CRM email service, run in Google Cloud Shell.
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions
mkdir -p ~/lcmail && cd ~/lcmail && curl -sSL -o package.json $B/package.json && curl -sSL -o index.js $B/index.js
echo "1/4 Turning on the Google services (1-2 minutes)…"
gcloud services enable secretmanager.googleapis.com cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com --project $P >/dev/null
setsec () { # name, mailbox
  echo; read -r -s -p "Type the password of $2 and press Enter (nothing shows while you type): " PW < /dev/tty; echo
  if gcloud secrets describe $1 --project $P >/dev/null 2>&1; then printf %s "$PW" | gcloud secrets versions add $1 --data-file=- --project $P >/dev/null; else printf %s "$PW" | gcloud secrets create $1 --data-file=- --replication-policy=automatic --project $P >/dev/null; fi
  unset PW; echo "   saved for $2"; }
echo "2/4 Mailbox passwords (kept in Google Secret Manager, never shown in the CRM)"
setsec LC_SMTP_PASS reservation@leceylan.me
setsec CV_SMTP_PASS reservation@curativevacations.com
NUM=$(gcloud projects describe $P --format='value(projectNumber)')
for S in LC_SMTP_PASS CV_SMTP_PASS; do gcloud secrets add-iam-policy-binding $S --member="serviceAccount:${NUM}-compute@developer.gserviceaccount.com" --role=roles/secretmanager.secretAccessor --project $P >/dev/null; done
echo "3/4 Installing the email service (3-5 minutes)…"
gcloud functions deploy sendMail --gen2 --runtime=nodejs20 --region=$R --source=. --entry-point=sendMail --trigger-http --allow-unauthenticated \
  --set-secrets=LC_SMTP_PASS=LC_SMTP_PASS:latest,CV_SMTP_PASS=CV_SMTP_PASS:latest --memory=256Mi --timeout=60s --project $P --quiet >/dev/null
echo "4/4 Done. The CRM email service is ready. You can close this window."
