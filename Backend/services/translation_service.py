import hashlib
import json
import logging
from collections import OrderedDict
from typing import Any, Optional

from google.genai import types

from services.geminiOcr_services import gemini_client

logger = logging.getLogger(__name__)

DEFAULT_LANGUAGE = "en"
TRANSLATION_MODEL = "gemini-2.5-flash-lite"
_MAX_CACHE_SIZE = 512

SUPPORTED_LANGUAGES: dict[str, dict[str, str]] = {
    "en": {
        "code": "en",
        "name": "English",
        "native_name": "English",
        "prompt_instruction": "Respond in clear, professional English.",
    },
    "fr": {
        "code": "fr",
        "name": "French",
        "native_name": "Français",
        "prompt_instruction": "Respond in clear, natural, professional French.",
    },
    "mfe": {
        "code": "mfe",
        "name": "Mauritian Creole",
        "native_name": "Kreol Morisien",
        "prompt_instruction": (
            "Respond in natural, clear, respectful Mauritian Creole (Kreol Morisien) "
            "using standard Grafi Larmoni spelling where appropriate."
        ),
    },
}

_LANGUAGE_ALIASES: dict[str, str] = {
    "en": "en",
    "eng": "en",
    "english": "en",
    "fr": "fr",
    "fra": "fr",
    "fre": "fr",
    "french": "fr",
    "francais": "fr",
    "français": "fr",
    "mfe": "mfe",
    "creole": "mfe",
    "kreol": "mfe",
    "mauritian creole": "mfe",
    "mauritian_creole": "mfe",
    "mauritian-creole": "mfe",
    "kreol morisien": "mfe",
    "morisien": "mfe",
    "cr": "mfe",
}


def _match_single_lang_tag(token: str | None) -> Optional[str]:
    if not token:
        return None
    cleaned = token.split(";", 1)[0].strip().lower()
    if not cleaned:
        return None
    if cleaned in _LANGUAGE_ALIASES:
        return _LANGUAGE_ALIASES[cleaned]
    primary = cleaned.split("-", 1)[0].split("_", 1)[0].strip()
    return _LANGUAGE_ALIASES.get(primary)


def normalize_language(raw: str | None) -> str:
    """Normalize a language code, name, or Accept-Language header to 'en', 'fr', or 'mfe'."""
    if not raw:
        return DEFAULT_LANGUAGE

    text = str(raw).strip()
    if not text:
        return DEFAULT_LANGUAGE

    # Direct match first (e.g., "mfe", "French", "Kreol Morisien")
    direct = _match_single_lang_tag(text)
    if direct:
        return direct

    # Parse Accept-Language style comma-separated list honoring q weights
    if "," in text:
        candidates: list[tuple[float, str]] = []
        for part in text.split(","):
            piece = part.strip()
            if not piece:
                continue
            q = 1.0
            if ";" in piece:
                segments = [seg.strip() for seg in piece.split(";")]
                lang_part = segments[0]
                for seg in segments[1:]:
                    if seg.lower().startswith("q="):
                        try:
                            q = float(seg[2:].strip())
                        except ValueError:
                            q = 0.0
            else:
                lang_part = piece
            matched = _match_single_lang_tag(lang_part)
            if matched:
                candidates.append((q, matched))
        if candidates:
            candidates.sort(key=lambda item: item[0], reverse=True)
            return candidates[0][1]

    return DEFAULT_LANGUAGE


def get_language_info(raw: str | None) -> dict[str, str]:
    """Return metadata dict for the normalized language code."""
    code = normalize_language(raw)
    return SUPPORTED_LANGUAGES[code]


def resolve_request_language(
    explicit_language: Any = None,
    x_app_language: Any = None,
    accept_language: Any = None,
) -> str:
    """Resolve effective request language with precedence: explicit -> X-App-Language -> Accept-Language -> 'en'."""
    for candidate in (explicit_language, x_app_language, accept_language):
        # Guard against FastAPI Query/Header descriptor objects when router functions are called directly in tests
        if isinstance(candidate, str) and candidate.strip():
            code = normalize_language(candidate)
            if code != DEFAULT_LANGUAGE or _explicitly_targets_english(candidate):
                return code
    return DEFAULT_LANGUAGE


def _explicitly_targets_english(raw: str) -> bool:
    for part in str(raw).split(","):
        if _match_single_lang_tag(part) == "en":
            return True
    return False


def build_n8n_language_fields(language: str | None) -> dict[str, str]:
    """Build standard language fields attached to n8n webhook API payloads."""
    info = get_language_info(language)
    return {
        "language": info["code"],
        "languageName": info["name"],
    }


def _cache_key(direction: str, target_lang: str, text: str) -> str:
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
    return f"{direction}:{target_lang}:{digest}"


class TranslationService:
    """Translation layer keeping internal logic & audit in English while localizing outputs."""

    def __init__(self) -> None:
        self._cache: OrderedDict[str, str] = OrderedDict()

    def _cache_get(self, key: str) -> Optional[str]:
        if key in self._cache:
            self._cache.move_to_end(key)
            return self._cache[key]
        return None

    def _cache_set(self, key: str, value: str) -> None:
        if len(self._cache) >= _MAX_CACHE_SIZE:
            self._cache.popitem(last=False)
        self._cache[key] = value

    def translate_text(
        self,
        text: str | None,
        target_language: str,
        *,
        preserve_if_already_target: bool = True,
    ) -> str:
        """Translate text into target_language while preserving formatting, numbers, and technical terms."""
        if not text:
            return ""
        raw = str(text)
        if not raw.strip():
            return raw

        info = get_language_info(target_language)
        code = info["code"]
        if code == "en" and not preserve_if_already_target:
            return raw
        if code == "en":
            # Canonical English fast path for internal English outputs
            return raw

        key = _cache_key(
            "to_target_keep" if preserve_if_already_target else "to_target",
            code,
            raw,
        )
        cached = self._cache_get(key)
        if cached is not None:
            return cached

        if code == "mfe":
            style_note = (
                "Use natural, clear, respectful Mauritian Creole (Kreol Morisien) "
                "with standard Grafi Larmoni spelling."
            )
        else:
            style_note = f"Use natural, clear, professional {info['name']}."

        keep_rule = (
            f"If the text is already completely written in {info['name']}, return it unchanged.\n"
            if preserve_if_already_target
            else ""
        )

        prompt = (
            f"You are a precise translation layer for ThemisCV, a fair CV screening platform.\n"
            f"Translate the text below into {info['name']} ({info['native_name']}).\n"
            f"{style_note}\n"
            "Rules:\n"
            f"{keep_rule}"
            "- Preserve ALL Markdown formatting, headings, bullet points, tables, and line breaks.\n"
            "- Preserve ALL numbers, percentages, scores, dates, email addresses, URLs, file names, and IDs verbatim.\n"
            "- Keep technical skill names, software tools, proper nouns, and brand names (like ThemisCV, Python, FastAPI, PostgreSQL) intact.\n"
            "- Do NOT add commentary, quotes, or extra explanations — output ONLY the translated text.\n\n"
            f"Text:\n{raw}"
        )

        try:
            response = gemini_client.models.generate_content(
                model=TRANSLATION_MODEL,
                contents=[prompt],
                config=types.GenerateContentConfig(temperature=0.1),
            )
            translated = (response.text or "").strip()
            if translated:
                self._cache_set(key, translated)
                return translated
        except Exception as exc:
            logger.warning(
                "Translation to %s failed; falling back to original text: %s",
                code,
                exc,
            )

        return raw

    def translate_to_english(
        self,
        text: str | None,
        *,
        source_language_hint: str | None = None,
    ) -> str:
        """Normalize text into canonical English for internal audit logs and fairness/bias scanning."""
        if not text:
            return ""
        raw = str(text)
        if not raw.strip():
            return raw

        hint_code = normalize_language(source_language_hint)
        if hint_code == "en":
            return raw

        key = _cache_key("to_en", hint_code, raw)
        cached = self._cache_get(key)
        if cached is not None:
            return cached

        hint_info = SUPPORTED_LANGUAGES[hint_code]
        prompt = (
            "You are a canonical English normalization layer for ThemisCV's audit and fairness system.\n"
            f"The input text may be in {hint_info['name']} ({hint_info['native_name']}) or already in English.\n"
            "Rules:\n"
            "- If the text is already completely written in English, return it unchanged.\n"
            "- Otherwise translate it accurately and faithfully into clear English.\n"
            "- Preserve ALL Markdown formatting, numbers, percentages, scores, dates, emails, URLs, file names, and technical terms.\n"
            "- Preserve exact meaning for compliance and bias auditing (do not soften or censor any statement).\n"
            "- Output ONLY the English text with no commentary.\n\n"
            f"Text:\n{raw}"
        )

        try:
            response = gemini_client.models.generate_content(
                model=TRANSLATION_MODEL,
                contents=[prompt],
                config=types.GenerateContentConfig(temperature=0.0),
            )
            english_text = (response.text or "").strip()
            if english_text:
                self._cache_set(key, english_text)
                return english_text
        except Exception as exc:
            logger.warning(
                "Canonical English normalization failed; retaining original text: %s",
                exc,
            )

        return raw

    def translate_batch(
        self,
        texts: list[str],
        target_language: str,
    ) -> list[str]:
        """Translate a list of strings in a single batched LLM call with per-item caching."""
        if not texts:
            return []

        info = get_language_info(target_language)
        code = info["code"]
        if code == "en":
            return list(texts)

        results = list(texts)
        missing_indices: list[int] = []
        unique_missing: dict[str, int] = {}
        payload_items: list[str] = []

        for idx, item in enumerate(texts):
            if not item or not str(item).strip():
                continue
            raw = str(item)
            key = _cache_key("to_target_keep", code, raw)
            cached = self._cache_get(key)
            if cached is not None:
                results[idx] = cached
                continue
            if raw not in unique_missing:
                unique_missing[raw] = len(payload_items)
                payload_items.append(raw)
            missing_indices.append(idx)

        if not payload_items:
            return results

        if code == "mfe":
            style_note = (
                "Use natural, clear, respectful Mauritian Creole (Kreol Morisien) "
                "with standard Grafi Larmoni spelling."
            )
        else:
            style_note = f"Use natural, clear, professional {info['name']}."

        prompt = (
            f"Translate each string in the JSON array below into {info['name']} ({info['native_name']}).\n"
            f"{style_note}\n"
            "Rules:\n"
            "- Return a JSON array of strings of the EXACT same length and order.\n"
            f"- If an item is already in {info['name']}, keep it unchanged.\n"
            "- Preserve all numbers, percentages, scores, IDs, dates, Markdown, emails, and technical terms.\n"
            "- Do not wrap output in markdown fences.\n\n"
            f"Input JSON array:\n{json.dumps(payload_items, ensure_ascii=False)}"
        )

        try:
            response = gemini_client.models.generate_content(
                model=TRANSLATION_MODEL,
                contents=[prompt],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
            parsed = json.loads(response.text)
            if isinstance(parsed, list) and len(parsed) == len(payload_items):
                translated_unique = [
                    str(val).strip() if val is not None and str(val).strip() else orig
                    for orig, val in zip(payload_items, parsed)
                ]
                for orig, trans in zip(payload_items, translated_unique):
                    self._cache_set(_cache_key("to_target_keep", code, orig), trans)
                for idx in missing_indices:
                    raw = str(texts[idx])
                    results[idx] = translated_unique[unique_missing[raw]]
                return results
        except Exception as exc:
            logger.warning(
                "Batch translation to %s failed; falling back to original texts: %s",
                code,
                exc,
            )

        return results

    def prepare_output_and_audit(
        self,
        text: str | None,
        language: str | None,
        *,
        trust_n8n_english: bool = False,
    ) -> dict[str, Any]:
        """
        Central output + audit translation layer.

        Returns both:
        - display_text: localized text in the user's selected language (for UI output)
        - canonical_english: English text (for internal storage, audit logs, and fairness checks)
        """
        raw = "" if text is None else str(text)
        info = get_language_info(language)
        code = info["code"]

        if code == "en" or not raw.strip():
            return {
                "language": code,
                "language_name": info["name"],
                "display_text": raw,
                "canonical_english": raw,
                "translated": False,
            }

        if trust_n8n_english:
            canonical_english = raw
            display_text = self.translate_text(
                raw,
                code,
                preserve_if_already_target=False,
            )
        else:
            display_text = self.translate_text(
                raw,
                code,
                preserve_if_already_target=True,
            )
            canonical_english = self.translate_to_english(
                raw,
                source_language_hint=code,
            )

        return {
            "language": code,
            "language_name": info["name"],
            "display_text": display_text,
            "canonical_english": canonical_english,
            "translated": (display_text != raw) or (canonical_english != raw),
        }

    def localize_audit_log_response(
        self,
        data: dict[str, Any],
        language: str | None,
    ) -> dict[str, Any]:
        """Localize human-readable fields of an audit log response while preserving canonical English."""
        info = get_language_info(language)
        code = info["code"]
        items = data.get("items") or []

        if code == "en" or not items:
            return {
                **data,
                "language": code,
                "language_name": info["name"],
            }

        texts_to_translate: list[str] = []
        mapping: list[tuple[int, str]] = []

        for idx, item in enumerate(items):
            why = item.get("why")
            if why and str(why).strip():
                mapping.append((idx, "why"))
                texts_to_translate.append(str(why))

            res_prod = item.get("result_produced")
            if isinstance(res_prod, dict):
                preview = res_prod.get("ai_explanation_preview")
                if preview and str(preview).strip():
                    mapping.append((idx, "preview"))
                    texts_to_translate.append(str(preview))

        translated = self.translate_batch(texts_to_translate, code)

        localized_items = [dict(item) for item in items]
        for item in localized_items:
            if item.get("why") is not None:
                item.setdefault("original_english_why", item["why"])
            if isinstance(item.get("result_produced"), dict):
                item["result_produced"] = dict(item["result_produced"])

        for (item_idx, field), value in zip(mapping, translated):
            if field == "why":
                localized_items[item_idx]["why"] = value
            elif field == "preview":
                localized_items[item_idx]["result_produced"][
                    "ai_explanation_preview"
                ] = value

        return {
            **data,
            "items": localized_items,
            "language": code,
            "language_name": info["name"],
        }

    def localize_fairness_report(
        self,
        report: dict[str, Any],
        language: str | None,
    ) -> dict[str, Any]:
        """Localize human-readable narrative fields of a fairness report while keeping metrics intact."""
        info = get_language_info(language)
        code = info["code"]

        if code == "en":
            return {
                **report,
                "language": code,
                "language_name": info["name"],
            }

        findings = [str(f) for f in (report.get("findings") or [])]
        recommendations = [str(r) for r in (report.get("recommendations") or [])]
        accuracy = dict(report.get("accuracy") or {})
        override_reasons = [
            dict(entry) for entry in (accuracy.get("recent_override_reasons") or [])
        ]
        override_why_texts = [
            str(entry.get("why") or "") for entry in override_reasons
        ]

        combined = findings + recommendations + override_why_texts
        translated = self.translate_batch(combined, code)

        f_len = len(findings)
        r_len = len(recommendations)

        localized_findings = translated[:f_len]
        localized_recommendations = translated[f_len : f_len + r_len]
        localized_whys = translated[f_len + r_len :]

        for entry, orig_why, new_why in zip(
            override_reasons, override_why_texts, localized_whys
        ):
            if orig_why:
                entry["original_english_why"] = orig_why
                entry["why"] = new_why

        accuracy["recent_override_reasons"] = override_reasons

        return {
            **report,
            "findings": localized_findings,
            "recommendations": localized_recommendations,
            "accuracy": accuracy,
            "original_english_findings": findings,
            "original_english_recommendations": recommendations,
            "language": code,
            "language_name": info["name"],
        }


translation_service = TranslationService()
