import os
import json
import urllib.request
from dotenv import load_dotenv

load_dotenv()
load_dotenv(dotenv_path="../.env")

api_key = os.getenv("GEMINI_API_KEY", "")
print(f"API Key present: {bool(api_key)}, length: {len(api_key)}")

url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
headers = {"Content-Type": "application/json"}
body = {
    "contents": [{
        "parts": [{"text": "Analyze this disruption: Heavy rain from 14:00 to 17:00 on COR-MAIN-01. Return JSON with disturbance_type, target_entity_type, target_entity_id, start_time, end_time, severity, description."}]
    }]
}

try:
    req = urllib.request.Request(url, data=json.dumps(body).encode('utf-8'), headers=headers)
    with urllib.request.urlopen(req) as resp:
        res_data = json.loads(resp.read().decode('utf-8'))
        text = res_data['candidates'][0]['content']['parts'][0]['text']
        print("Gemini Response:\n", text[:300])
except Exception as e:
    print("Gemini API error:", e)

