import urllib.request
import urllib.parse
import json

url = 'http://127.0.0.1:8000/api/auth/login'
data = urllib.parse.urlencode({'username': 'admin', 'password': 'admin123'}).encode('utf-8')
headers = {'Content-Type': 'application/x-www-form-urlencoded'}

try:
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req) as resp:
        res = json.loads(resp.read().decode())
        print("LOGIN API SUCCESS:", res.keys())
        token = res.get('access_token')

        # Test GET /api/auth/me
        req_me = urllib.request.Request('http://127.0.0.1:8000/api/auth/me', headers={'Authorization': f'Bearer {token}'})
        with urllib.request.urlopen(req_me) as resp_me:
            user_me = json.loads(resp_me.read().decode())
            print("USER ME SUCCESS:", user_me)
except Exception as e:
    print("Login API error:", e)

