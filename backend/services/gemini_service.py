"""
Gemini AI Disruption Analyzer Service
======================================
Uses Gemini API (from .env) to analyze complex natural-language railway disruption
situations against real database context (train timetables, corridors, tasks,
departments, block windows) and output structured parameters for CP-SAT rescheduling.
"""

import os
import json
import logging
import urllib.request
from typing import Dict, Any, List, Optional
from dotenv import load_dotenv

logger = logging.getLogger(__name__)

# Load .env file
load_dotenv()
load_dotenv(dotenv_path="../.env")


class GeminiDisruptionAnalyzer:
    """Gemini API wrapper for structured railway disruption situation analysis."""

    PREFERRED_MODELS = [
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
        "gemini-pro-latest",
        "gemini-2.5-flash",
    ]

    def __init__(self) -> None:
        self.api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if not self.api_key:
            logger.warning("[GeminiService] GEMINI_API_KEY not found in environment — will use fallback parser.")

    def analyze_situation(
        self,
        situation_text: str,
        db_context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Analyze a natural language disruption situation using Gemini API.
        Returns a structured dictionary with disturbance parameters and AI insights.
        """
        if not situation_text or not str(situation_text).strip():
            return self._fallback_result(situation_text)

        if not self.api_key:
            logger.info("[GeminiService] No API key — using rule-based parser fallback.")
            return self._fallback_result(situation_text)

        context_str = ""
        if db_context:
            c_codes = db_context.get("corridor_codes", ["COR-MAIN-01", "C01", "CORR_01"])
            t_trains = db_context.get("train_numbers", ["12605", "12606", "12615"])
            depts = db_context.get("departments", ["engineering", "signalling", "traction", "civil"])
            context_str = f"""
Existing Railway Master Context:
- Available Corridors: {', '.join(c_codes[:10])}
- Train Numbers: {', '.join(t_trains[:10])}
- Active Departments: {', '.join(depts)}
"""

        prompt = f"""
You are an expert Indian Railways Automatic Block Planning AI.
Analyze the following operational disruption situation:

Situation Description: "{situation_text}"
{context_str}

Extract and structure the operational disruption parameters into a VALID JSON OBJECT ONLY (no markdown fences, no extra text):
{{
  "disturbance_type": "<one of: weather, train_delay, train_cancellation, train_addition, section_unavailable, signal_failure, ohe_issue, asset_failure, duration_increase, emergency_maintenance, crew_unavailable, resource_unavailable, block_window_reduction, corridor_restriction>",
  "target_entity_type": "<one of: corridor, section, train, task, asset, crew, resource>",
  "target_entity_id": "<exact entity ID or corridor code like COR-MAIN-01, Train 12605, TMS_015>",
  "start_time": "<HH:MM format, default 14:00 if not mentioned>",
  "end_time": "<HH:MM format, default 17:00 if not mentioned>",
  "impact_magnitude": <integer minutes delay or duration increase, default 30>,
  "severity": "<one of: critical, high, medium, low>",
  "description": "{situation_text}",
  "ai_situation_analysis": "<Brief 2-sentence executive operational analysis of the incident>",
  "ai_departmental_time_allocation": {{
    "engineering": "Assigned time window: 17:15 - 19:15",
    "signalling": "Assigned time window: 19:30 - 21:30",
    "traction": "Assigned time window: 01:00 - 05:00"
  }},
  "ai_recommended_priorities": [
    "Prioritize critical and overdue maintenance tasks first",
    "Shift non-urgent maintenance to night block windows (01:00 - 05:00)"
  ]
}}
"""

        for model_name in self.PREFERRED_MODELS:
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={self.api_key}"
                headers = {"Content-Type": "application/json"}
                body = {
                    "contents": [{
                        "parts": [{"text": prompt}]
                    }]
                }

                req = urllib.request.Request(url, data=json.dumps(body).encode('utf-8'), headers=headers)
                with urllib.request.urlopen(req, timeout=10) as resp:
                    res_data = json.loads(resp.read().decode('utf-8'))
                    raw_text = res_data['candidates'][0]['content']['parts'][0]['text'].strip()

                    # Strip markdown block formatting if present
                    if raw_text.startswith("```"):
                        raw_text = re.sub(r"^```(?:json)?\s*", "", raw_text)
                        raw_text = re.sub(r"\s*```$", "", raw_text)

                    parsed = json.loads(raw_text)
                    parsed["model_used"] = model_name
                    parsed["ai_powered"] = True
                    logger.info("[GeminiService] Successfully parsed situation via %s", model_name)
                    return parsed
            except Exception as exc:
                logger.warning("[GeminiService] Model %s call failed: %s", model_name, exc)
                continue

        logger.warning("[GeminiService] All Gemini models failed — falling back to rule-based parser.")
        return self._fallback_result(situation_text)

    def _fallback_result(self, text: str) -> Dict[str, Any]:
        """Fallback rule-based parser if Gemini API is unavailable."""
        from optimization.what_if import parse_natural_language_disturbance
        parsed = parse_natural_language_disturbance(text)
        parsed["model_used"] = "rule-based-fallback"
        parsed["ai_powered"] = False
        parsed["ai_situation_analysis"] = f"Operational disruption identified: {parsed.get('disturbance_type')} on {parsed.get('target_entity_id')}."
        parsed["ai_departmental_time_allocation"] = {
            "engineering": "Shifted to 17:15 - 19:15 window",
            "signalling": "Shifted to 19:30 - 21:30 window",
            "traction": "Shifted to 01:00 - 05:00 window",
        }
        parsed["ai_recommended_priorities"] = [
            "Prioritize overdue critical track and signal safety tasks",
            "Reschedule overlapping maintenance to post-disturbance candidate windows",
        ]
        return parsed


# Singleton instance
gemini_analyzer = GeminiDisruptionAnalyzer()

