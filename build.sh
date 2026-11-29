#!/bin/sh
# builds docs/ with hashed file names so browsers always load the newest version
set -e
rm -rf docs/app*.js docs/chunks
npx esbuild src/app.js --bundle --splitting --format=esm --minify --target=es2020 --outdir=docs --entry-names=[name]-[hash] --chunk-names=chunks/[name]-[hash] --log-level=error
APP=$(cd docs && ls app-*.js)
CSSV=$(md5sum docs/styles.css | cut -c1-8)
sed -i -E "s#src=\"app[^\"]*\.js\"#src=\"$APP\"#; s#href=\"styles\.css[^\"]*\"#href=\"styles.css?v=$CSSV\"#" docs/index.html
echo "built $APP"
# mirror the same build to the CRM address (crm.leceylan.ae) if that repository is checked out next to this one
if [ -d ../le-ceylan-crm-staff/.git ]; then
  rm -rf ../le-ceylan-crm-staff/docs && cp -r docs ../le-ceylan-crm-staff/docs
  echo "crm.leceylan.ae" > ../le-ceylan-crm-staff/docs/CNAME
  echo "mirrored to le-ceylan-crm-staff"
fi
# mirror to the agent portal (agents.leceylan.ae)
if [ -d ../le-ceylan-crm-agents/.git ]; then
  rm -rf ../le-ceylan-crm-agents/docs && cp -r docs ../le-ceylan-crm-agents/docs
  echo "agents.leceylan.ae" > ../le-ceylan-crm-agents/docs/CNAME
  echo "mirrored to le-ceylan-crm-agents"
fi
