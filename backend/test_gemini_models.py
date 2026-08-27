import os
import json
import urllib.request
from dotenv import load_dotenv

load_dotenv()
load_dotenv(dotenv_path="../.env")

api_key = os.getenv("GEMINI_API_KEY", "")

url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"

try:
    req = urllib.request.Request(url)
    with urllib.request.urlopen(req) as resp:
        res_data = json.loads(resp.read().decode('utf-8'))
        models = [m['name'] for m in res_data.get('models', []) if 'generateContent' in m.get('supportedGenerationMethods', [])]
        print("Available models:\n", models)
except Exception as e:
    print("Error listing models:", e)

