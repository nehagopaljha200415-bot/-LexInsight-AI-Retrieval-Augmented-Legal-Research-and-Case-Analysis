from __future__ import annotations

import re

TOKEN_PATTERN = re.compile(r"[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*")
PROVISION_PATTERN = re.compile(
    r"\b(section|sec\.?|s\.?|article)\s+([0-9]+[A-Za-z]?(?:\([0-9A-Za-z]+\))?)(?![A-Za-z0-9])",
    re.IGNORECASE,
)
ACT_PATTERN = re.compile(
    r"\b((?:Code\s+of\s+[A-Za-z][A-Za-z.'&-]*(?:\s+[A-Za-z][A-Za-z.'&-]*){0,5})|"
    r"(?:(?:(?:the|of|under)\s+)?[A-Za-z][A-Za-z.'&-]*"
    r"(?:\s+(?:(?:the|of|and|for)\s+)?[A-Za-z][A-Za-z.'&-]*){0,8}\s+"
    r"(?:Act|Code|Constitution|Rules|Regulations)(?:\s+of\s+India)?))(?:,?\s+\d{4})?\b",
    re.IGNORECASE,
)
CASE_PATTERN = re.compile(
    r"\b([A-Z][A-Za-z.&'-]*(?:\s+(?:[A-Z][A-Za-z.&'-]*|of|the|and|for)){0,7}\s+"
    r"v(?:\.|s\.?|ersus)?\s+[A-Z][A-Za-z.&'-]*(?:\s+(?:[A-Z][A-Za-z.&'-]*|of|the|and|for)){0,7})\b",
)
GENERIC_TERMS = {
    "act", "acts", "article", "articles", "case", "cases", "code", "court",
    "judgment", "law", "legal", "section", "sec", "regulation", "regulations",
    "rule", "rules", "s", "the", "v", "versus", "vs",
}
KEYWORD_STOP_WORDS = GENERIC_TERMS | {
    "a", "an", "are", "as", "at", "be", "been", "being", "but", "can", "do",
    "does", "for", "from", "has", "have", "having", "if", "in", "into", "is",
    "it", "its", "may", "not", "of", "on", "or", "that", "this", "to", "was", "were",
    "what", "when", "where", "which", "who", "will", "with",
}


def _normalize_act_name(value: str) -> str:
    normalized = re.sub(r"^(?:(?:the|of|under)\s+)+", "", value, flags=re.IGNORECASE)
    return normalized.strip()


def understand_legal_query(query: str) -> dict:
    """Extract explicit legal entities and topical terms without external lookups."""
    cleaned_query = query.strip()
    provision = PROVISION_PATTERN.search(cleaned_query)
    act = ACT_PATTERN.search(cleaned_query)
    case = CASE_PATTERN.search(cleaned_query)

    remaining = cleaned_query
    for match in sorted(
        (match for match in (provision, act, case) if match is not None),
        key=lambda item: item.start(),
        reverse=True,
    ):
        remaining = f"{remaining[:match.start()]} {remaining[match.end():]}"

    keywords = [
        token.casefold()
        for token in TOKEN_PATTERN.findall(cleaned_query)
        if token.casefold() not in KEYWORD_STOP_WORDS
        and not token.isdigit()
        and not re.fullmatch(r"\d{4}", token)
    ]
    topic_keywords = [
        token.casefold()
        for token in TOKEN_PATTERN.findall(remaining)
        if token.casefold() not in GENERIC_TERMS
        and not token.isdigit()
        and not re.fullmatch(r"\d{4}", token)
    ]
    legal_topic = " ".join(dict.fromkeys(topic_keywords)) or None

    return {
        "act": _normalize_act_name(act.group(1)) if act else None,
        "section": (
            provision.group(2)
            if provision and provision.group(1).casefold() not in {"article"}
            else None
        ),
        "article": (
            provision.group(2)
            if provision and provision.group(1).casefold() == "article"
            else None
        ),
        "legalTopic": legal_topic,
        "caseName": case.group(1).strip() if case else None,
        "keywords": list(dict.fromkeys(keywords)),
    }
