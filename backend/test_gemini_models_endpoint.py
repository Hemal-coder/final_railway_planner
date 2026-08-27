import os
import json
import urllib.request
from dotenv import load_dotenv

load_dotenv()
load_dotenv(dotenv_path="../.env")

api_key = os.getenv("GEMINI_API_KEY", "")

models_to_test = [
    "gemini-flash-latest",
    "gemini-2.5-flash",
    "gemini-flash-lite-latest",
    "gemini-pro-latest",
]

for m in models_to_test:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
    headers = {"Content-Type": "application/json"}
    body = {
        "contents": [{
            "parts": [{"text": "Hello, respond with OK."}]
        }]
    }
    try:
        req = urllib.request.Request(url, data=json.dumps(body).encode('utf-8'), headers=headers)
        with urllib.request.urlopen(req) as resp:
            res_data = json.loads(resp.read().decode('utf-8'))
            text = res_data['candidates'][0]['content']['parts'][0]['text']
            print(f"Model {m} SUCCESS:\n", text.strip())
            break
    except Exception as e:
        print(f"Model {m} error:", e)

