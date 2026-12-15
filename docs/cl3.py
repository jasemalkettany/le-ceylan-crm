import json,subprocess,urllib.request,collections,sys
T=subprocess.check_output(['gcloud','auth','print-access-token']).decode().strip()
B='https://firestore.googleapis.com/v1/projects/le-ceylan-crm/databases/(default)/documents'
def call(u,d=None,m=None):
    r=urllib.request.Request(u,data=json.dumps(d).encode() if d else None,method=m or ('POST' if d else 'GET'),headers={'Authorization':'Bearer '+T,'Content-Type':'application/json'})
    return json.loads(urllib.request.urlopen(r).read() or b'{}')
c=collections.Counter()
for col,fld in [('rates','supplier'),('suppliers','name')]:
    d={'structuredQuery':{'from':[{'collectionId':col}]}}
    for x in call(B+':runQuery',d):
        n=x.get('document',{}).get('fields',{}).get(fld,{}).get('stringValue','')
        if 'renn' in n.lower(): c[(col,n)]+=1
print(dict(c))
for i in sys.argv[1:]:
    call(B+'/suppliers/'+i,m='DELETE'); print('deleted',i)
