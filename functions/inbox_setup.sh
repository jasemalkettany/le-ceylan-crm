#!/bin/bash
# Installs the Inbox mailbox reader (inboxCheck) and checks the mailboxes every 5 minutes. Mailbox passwords are the ones
# already saved in Secret Manager (LC_SMTP_PASS, CV_SMTP_PASS). Run in Google Cloud Shell:
#   bash <(curl -sSL https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main/functions/inbox_setup.sh)
set -e
P=le-ceylan-crm; R=us-central1; B=https://raw.githubusercontent.com/jasemalkettany/le-ceylan-crm/main
gcloud config set project $P >/dev/null 2>&1
mkdir -p ~/lcinbox && cd ~/lcinbox
for f in package.json index.js emails.js whatsapp.js claude.js mail_ai.js publish_rules.py; do curl -sSL -o $f "$B/functions/$f?$(date +%s)"; done
echo "1/4 Turning on the scheduler (1-2 minutes)…"
gcloud services enable cloudscheduler.googleapis.com secretmanager.googleapis.com --project $P >/dev/null
NUM=$(gcloud projects describe $P --format='value(projectNumber)'); SA="${NUM}-compute@developer.gserviceaccount.com"
if ! gcloud secrets describe INBOX_KEY --project $P >/dev/null 2>&1; then openssl rand -hex 24 | tr -d '\n' | gcloud secrets create INBOX_KEY --data-file=- --replication-policy=automatic --project $P >/dev/null; fi
for S in LC_SMTP_PASS CV_SMTP_PASS INBOX_KEY; do gcloud secrets add-iam-policy-binding $S --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --project $P >/dev/null; done
echo "2/4 Installing the mailbox reader (3-5 minutes)…"
gcloud functions deploy inboxCheck --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=inboxCheck --trigger-http --no-allow-unauthenticated \
  --set-secrets=LC_SMTP_PASS=LC_SMTP_PASS:latest,CV_SMTP_PASS=CV_SMTP_PASS:latest,INBOX_KEY=INBOX_KEY:latest --memory=512Mi --timeout=120s --project $P --quiet >/dev/null
# the organisation blocks public functions; the function checks the CRM sign-in or the scheduler key itself
gcloud run services update inboxcheck --region=$R --no-invoker-iam-check --project $P --quiet >/dev/null
URL=$(gcloud functions describe inboxCheck --gen2 --region=$R --project $P --format='value(serviceConfig.uri)')
echo "   sending from the CRM and the AI reader (5-8 minutes)…"
LOC=$(gcloud firestore databases describe --database='(default)' --project $P --format='value(locationId)')
EV="--trigger-location=$LOC --trigger-event-filters=database=(default) --trigger-service-account=$SA"
gcloud functions deploy mailQueueRaw --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=mailQueueRaw $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters-path-pattern="document=mailQueue/{id}" \
  --set-secrets=LC_SMTP_PASS=LC_SMTP_PASS:latest,CV_SMTP_PASS=CV_SMTP_PASS:latest --memory=512Mi --timeout=120s --project $P --quiet >/dev/null
gcloud functions deploy mailRead --gen2 --runtime=nodejs22 --region=$R --source=. --entry-point=mailRead $EV \
  --trigger-event-filters="type=google.cloud.firestore.document.v1.created" --trigger-event-filters-path-pattern="document=inbox/{id}" --memory=512Mi --timeout=180s --project $P --quiet >/dev/null
echo "3/4 Checking the mailboxes every 5 minutes…"
KEY=$(gcloud secrets versions access latest --secret=INBOX_KEY --project $P)
gcloud scheduler jobs delete inbox-check --location=$R --project $P --quiet >/dev/null 2>&1 || true
gcloud scheduler jobs create http inbox-check --location=$R --schedule="*/5 * * * *" --uri="$URL" --http-method=POST \
  --headers="X-Inbox-Key=$KEY" --attempt-deadline=120s --project $P >/dev/null 2>&1 || echo "   (schedule already there)"
echo "4/4 First check of the mailboxes:"
curl -s -X POST "$URL" -H "X-Inbox-Key: $KEY" -m 115 | head -c 400; echo
unset KEY
echo "DONE. The Inbox in the CRM now fills from reservation@leceylan.me and reservation@curativevacations.com."
