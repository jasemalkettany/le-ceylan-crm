#!/bin/bash
# One-time setup of the CRM email service + Inbox, run in Google Cloud Shell:
#   bash <(curl -sSL https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions/mail_setup.sh)
# Mailbox passwords are typed by you and kept in Google Secret Manager. Nobody sees them in the CRM.
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions
gcloud config set project $P >/dev/null 2>&1
mkdir -p ~/lcmail && cd ~/lcmail
for f in package.json index.js emails.js whatsapp.js claude.js mail_ai.js publish_rules.py; do curl -sSL -o $f "$B/$f?$(date +%s)"; done
curl -sSL -o firestore.rules "https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/firestore.rules?$(date +%s)"

echo "1/6 Turning on the Google services (1-2 minutes)…"
gcloud services enable secretmanager.googleapis.com cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  run.googleapis.com eventarc.googleapis.com pubsub.googleapis.com cloudscheduler.googleapis.com firebaserules.googleapis.com --project $P >/dev/null

setsec () { # name, mailbox
  if gcloud secrets describe $1 --project $P >/dev/null 2>&1; then
    read -r -p "   The password of $2 is already saved. Type it again? (y/N) " A < /dev/tty; [ "$A" = "y" ] || { echo "   kept"; return; }
  fi
  read -r -s -p "   Type the password of $2 and press Enter (nothing shows while you type): " PW < /dev/tty; echo
  if gcloud secrets describe $1 --project $P >/dev/null 2>&1; then printf %s "$PW" | gcloud secrets versions add $1 --data-file=- --project $P >/dev/null
  else printf %s "$PW" | gcloud secrets create $1 --data-file=- --replication-policy=automatic --project $P >/dev/null; fi
  unset PW; echo "   saved for $2"; }
echo "2/6 Mailbox passwords"
setsec LC_SMTP_PASS reservation@leceylan.me
setsec CV_SMTP_PASS reservation@curativevacations.com
if ! gcloud secrets describe INBOX_KEY --project $P >/dev/null 2>&1; then openssl rand -hex 24 | tr -d '\n' | gcloud secrets create INBOX_KEY --data-file=- --replication-policy=automatic --project $P >/dev/null; fi
NUM=$(gcloud projects describe $P --format='value(projectNumber)'); SA="${NUM}-compute@developer.gserviceaccount.com"
for S in LC_SMTP_PASS CV_SMTP_PASS INBOX_KEY; do gcloud secrets add-iam-policy-binding $S --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --project $P >/dev/null; done
gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role=roles/eventarc.eventReceiver --condition=None >/dev/null 2>&1 || true

echo "3/6 Installing the email sender (3-5 minutes)…"
LOC=$(gcloud firestore databases describe --database='(default)' --project $P --format='value(locationId)')
gcloud functions deploy mailQueueRaw --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=mailQueueRaw \
  --trigger-location=$LOC --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters="database=(default)" \
  --trigger-event-filters-path-pattern="document=mailQueue/{id}" --trigger-service-account=$SA \
  --set-secrets=LC_SMTP_PASS=LC_SMTP_PASS:latest,CV_SMTP_PASS=CV_SMTP_PASS:latest --memory=512Mi --timeout=120s --project $P --quiet >/dev/null

echo "4/6 Installing the Inbox reader (3-5 minutes)…"
gcloud functions deploy inboxCheck --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=inboxCheck --trigger-http --allow-unauthenticated \
  --set-secrets=LC_SMTP_PASS=LC_SMTP_PASS:latest,CV_SMTP_PASS=CV_SMTP_PASS:latest,INBOX_KEY=INBOX_KEY:latest --memory=512Mi --timeout=120s --project $P --quiet >/dev/null
URL=$(gcloud functions describe inboxCheck --gen2 --region=$R --project $P --format='value(serviceConfig.uri)')

echo "5/6 Checking the mailboxes every 5 minutes…"
KEY=$(gcloud secrets versions access latest --secret=INBOX_KEY --project $P)
gcloud scheduler jobs delete inbox-check --location=$R --project $P --quiet >/dev/null 2>&1 || true
gcloud scheduler jobs create http inbox-check --location=$R --schedule="*/5 * * * *" --uri="$URL" --http-method=POST \
  --headers="X-Inbox-Key=$KEY" --attempt-deadline=120s --project $P >/dev/null
unset KEY

echo "6/6 Updating the database rules…"
python3 publish_rules.py firestore.rules >/dev/null
echo "   first check of the mailboxes:"; curl -s -X POST "$URL" -H "X-Inbox-Key: $(gcloud secrets versions access latest --secret=INBOX_KEY --project $P)" -m 115 | head -c 400; echo
echo "DONE. Emails send from the CRM and replies arrive in CRM → Chat & tasks → Inbox. You can close this window."
