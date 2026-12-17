import json,subprocess,urllib.request
T=subprocess.check_output(['gcloud','auth','print-access-token']).decode().strip()
B='https://firestore.googleapis.com/v1/projects/le-ceylan-crm/databases/(default)/documents'
d={'structuredQuery':{'from':[{'collectionId':'mailQueue'}],'orderBy':[{'field':{'fieldPath':'createdAt'},'direction':'DESCENDING'}],'limit':6}}
r=urllib.request.Request(B+':runQuery',data=json.dumps(d).encode(),headers={'Authorization':'Bearer '+T,'Content-Type':'application/json'})
for x in json.loads(urllib.request.urlopen(r).read()):
    f=x.get('document',{}).get('fields',{});g=lambda k:list(f.get(k,{}).values())[0] if k in f else ''
    print(g('createdAt'),g('status'),g('to'),g('box'),g('co'),'|',str(g('subject'))[:40],'|',g('from'),'|',str(g('error'))[:300]);print()
s=urllib.request.Request(B+'/settings/main',headers={'Authorization':'Bearer '+T})
c=json.loads(urllib.request.urlopen(s).read()).get('fields',{})
print(json.dumps(c.get('companies',{}))[:1500].replace('stringValue','s'))
