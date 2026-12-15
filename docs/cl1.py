import json,subprocess,sys,urllib.request
P='le-ceylan-crm';T=subprocess.check_output(['gcloud','auth','print-access-token']).decode().strip()
B=f'https://firestore.googleapis.com/v1/projects/{P}/databases/(default)/documents'
def req(u,d=None,m=None):
    r=urllib.request.Request(u,data=json.dumps(d).encode() if d else None,method=m or ('POST' if d else 'GET'),headers={'Authorization':'Bearer '+T,'Content-Type':'application/json'})
    return json.loads(urllib.request.urlopen(r).read() or b'{}')
names=['Villa Nautica, Maldives','Brennia Kottefaru','Villa Nautica']
out=[]
for n in names:
    q={'structuredQuery':{'from':[{'collectionId':'suppliers'}],'where':{'fieldFilter':{'field':{'fieldPath':'name'},'op':'EQUAL','value':{'stringValue':n}}}}}
    for x in req(B+':runQuery',q):
        d=x.get('document')
        if not d: continue
        f=d.get('fields',{})
        rq={'structuredQuery':{'from':[{'collectionId':'rates'}],'where':{'fieldFilter':{'field':{'fieldPath':'supplier'},'op':'EQUAL','value':{'stringValue':n}}},'limit':1}}
        out.append((d['name'].split('/')[-1],n,len(f),sorted(f)[:12]))
for o in out: print(o)
rates={}
for n in names:
    rq={'structuredQuery':{'from':[{'collectionId':'rates'}],'where':{'fieldFilter':{'field':{'fieldPath':'supplier'},'op':'EQUAL','value':{'stringValue':n}}}}}
    rates[n]=len([x for x in req(B+':runQuery',rq) if x.get('document')])
print('RATES',rates)
if len(sys.argv)>1:
    for i in sys.argv[1:]:
        req(B+'/suppliers/'+i,m='DELETE'); print('deleted',i)
