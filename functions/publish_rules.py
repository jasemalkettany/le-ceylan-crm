# Publishes firestore.rules to the le-ceylan-crm project (run in Cloud Shell)
import json, subprocess, urllib.request, sys
P = 'le-ceylan-crm'; src = open(sys.argv[1]).read()
tok = subprocess.check_output(['gcloud', 'auth', 'print-access-token']).decode().strip()
def call(method, url, body):
    r = urllib.request.Request(url, data=json.dumps(body).encode(), method=method, headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json', 'X-Goog-User-Project': P})
    return json.loads(urllib.request.urlopen(r).read())
rs = call('POST', f'https://firebaserules.googleapis.com/v1/projects/{P}/rulesets', {'source': {'files': [{'name': 'firestore.rules', 'content': src}]}})
call('PATCH', f'https://firebaserules.googleapis.com/v1/projects/{P}/releases/cloud.firestore', {'release': {'name': f'projects/{P}/releases/cloud.firestore', 'rulesetName': rs['name']}})
print('RULES PUBLISHED', rs['name'])
