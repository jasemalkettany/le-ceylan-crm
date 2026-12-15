import json,subprocess,urllib.request
T=subprocess.check_output(['gcloud','auth','print-access-token']).decode().strip()
B='https://firestore.googleapis.com/v1/projects/le-ceylan-crm/databases/(default)/documents'
def q(col,f,v):
    d={'structuredQuery':{'from':[{'collectionId':col}],'where':{'fieldFilter':{'field':{'fieldPath':f},'op':'EQUAL','value':{'stringValue':v}}}}}
    r=urllib.request.Request(B+':runQuery',data=json.dumps(d).encode(),headers={'Authorization':'Bearer '+T,'Content-Type':'application/json'})
    return [x['document'] for x in json.loads(urllib.request.urlopen(r).read()) if x.get('document')]
for d in q('suppliers','destination','Maldives'):
    n=d['fields'].get('name',{}).get('stringValue','')
    if 'renn' in n.lower() or 'autica' in n.lower(): print(d['name'].split('/')[-1],repr(n),len(d['fields']),len(q('rates','supplier',n)))
