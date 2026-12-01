# Cloud Shell helper: list Sri Lanka hotel suppliers with their area, or set a hotel's area.
#   python3 sup.py list            -> id | name | city
#   python3 sup.py set <id> <City> -> updates suppliers/<id>.city (and its rates' city)
import json, subprocess, sys, urllib.request
P = 'https://firestore.googleapis.com/v1/projects/le-ceylan-crm/databases/(default)/documents'
TOK = subprocess.check_output(['gcloud', 'auth', 'print-access-token']).decode().strip()
def req(url, body=None, method=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method or ('POST' if body is not None else 'GET'), headers={'Authorization': 'Bearer ' + TOK, 'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(r))
def q(col, field, val, sel):
    return [x['document'] for x in req(P + ':runQuery', {'structuredQuery': {'from': [{'collectionId': col}], 'where': {'fieldFilter': {'field': {'fieldPath': field}, 'op': 'EQUAL', 'value': {'stringValue': val}}}, 'select': {'fields': [{'fieldPath': f} for f in sel]}}}) if 'document' in x]
sv = lambda d, k: d.get('fields', {}).get(k, {}).get('stringValue', '')
if sys.argv[1] == 'list':
    rows = [d for d in q('suppliers', 'type', 'Hotel', ['name', 'city', 'destination']) if 'sri' in sv(d, 'destination').lower()]
    for d in sorted(rows, key=lambda d: (sv(d, 'city'), sv(d, 'name'))): print(d['name'].split('/')[-1], '|', sv(d, 'name'), '|', sv(d, 'city'))
elif sys.argv[1] == 'set':
    sid, city = sys.argv[2], ' '.join(sys.argv[3:])
    req(P + '/suppliers/' + sid + '?updateMask.fieldPaths=city', {'fields': {'city': {'stringValue': city}}}, 'PATCH')
    n = 0
    for d in q('rates', 'supplierId', sid, ['city']):
        req('https://firestore.googleapis.com/v1/' + d['name'] + '?updateMask.fieldPaths=city', {'fields': {'city': {'stringValue': city}}}, 'PATCH'); n += 1
    print('set', sid, city, 'rates', n)
