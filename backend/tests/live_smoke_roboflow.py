"""Live check: Roboflow detect-damage proxy -> complaint creation -> persistence.

Self-cleaning: soft-deletes the throwaway report it creates.
"""
import base64
import io
import sys

import requests
from PIL import Image, ImageDraw

API = 'http://127.0.0.1:8000/api/v1'


def check(label, condition, detail=''):
    if not condition:
        print(f'FAIL: {label} {detail}')
        sys.exit(1)
    print(f'  ok: {label}')


buffer = io.BytesIO()
image = Image.new('RGB', (640, 480), color=(120, 120, 120))
draw = ImageDraw.Draw(image)
draw.ellipse([200, 180, 420, 330], fill=(35, 35, 38))
draw.ellipse([240, 210, 380, 300], fill=(15, 15, 18))
image.save(buffer, format='JPEG', quality=85)
photo_bytes = buffer.getvalue()
data_url = 'data:image/jpeg;base64,' + base64.b64encode(photo_bytes).decode()

login = requests.post(f'{API}/auth/login/', json={'identifier': '+919876543210', 'password': 'demo1234'}, timeout=30)
check('citizen login', login.status_code == 200, login.text[:200])
token = login.json()['data']['access']
headers = {'Authorization': f'Bearer {token}'}

print('1. Detection proxy (Roboflow workflow)')
detect = requests.post(f'{API}/complaints/detect-damage/', json={'image': data_url}, headers=headers, timeout=90)
check('detect-damage 200', detect.status_code == 200, detect.text[:300])
result = detect.json()['data']
check('detection result present', result is not None, str(detect.json())[:300])
check('pothole detected', result['detected'] is True and result['primary_label'] == 'Pothole', str(result)[:300])
check('summary formatted', 'confidence' in result['summary'], result['summary'])
print('   ->', result['summary'])

print('2. Submit report with detection attached')
create = requests.post(
    f'{API}/complaints/',
    headers=headers,
    files={'images': ('road.jpg', photo_bytes, 'image/jpeg')},
    data={
        'title': 'Pothole scan check', 'description': 'Live Roboflow integration check.',
        'category': 'POTHOLE', 'severity': 3,
        'latitude': '22.5726', 'longitude': '88.3639', 'address': 'Kalyani',
        'damage_detection': __import__('json').dumps(result),
    },
    timeout=60,
)
check('complaint created', create.status_code == 201, create.text[:300])
record = create.json()['data']
check('detection persisted on create response', record.get('damage_detection', {}).get('detected') is True, str(record.get('damage_detection'))[:200])
complaint_id = record['id']

print('3. Reload persistence (my reports)')
listing = requests.get(f'{API}/complaints/my/?page_size=100', headers=headers, timeout=30)
check('my reports 200', listing.status_code == 200)
rows = listing.json()['data']
rows = rows if isinstance(rows, list) else rows.get('results', [])
mine = next((row for row in rows if str(row.get('id')) == str(complaint_id)), None)
check('report found after reload', mine is not None)
check('detection survives reload', mine.get('damage_detection', {}).get('detected') is True, str(mine.get('damage_detection'))[:200])

print('4. Cleanup')
delete = requests.delete(f'{API}/complaints/{complaint_id}/', headers=headers, timeout=30)
check('throwaway report soft-deleted', delete.status_code in (200, 204), delete.text[:200])

print('\nALL ROBOFLOW LIVE CHECKS PASSED')