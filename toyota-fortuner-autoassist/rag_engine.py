"""
Simple Hybrid RAG Engine for Toyota Fortuner AutoAssist.
Combines BM25 keyword scoring + TF-IDF cosine similarity over manual chunks,
with optional Llama 3.3 70B synthesis via OpenRouter API.
"""

from __future__ import annotations

import json
import math
import os
import re
import urllib.error
import urllib.request
from collections import Counter

MANUAL_CHUNKS = [
    {
        "id": "TF-FUEL-014",
        "code": "P0087",
        "system": "Fuel System",
        "title": "Fuel Rail / System Pressure Too Low",
        "manual_section": "1GD-FTV 2.8L Repair Manual · p.142",
        "key_spec": "Rail Pressure: 32–38 MPa idle | SCV: 1.9–2.3 Ω",
        "symptoms": "Loss of power above 2500 RPM, limp mode, hard cranking, stalling under load.",
        "content": (
            "DTC P0087 triggers when actual common-rail pressure drops 25 MPa below ECM target. "
            "Top causes on Toyota Fortuner 1GD-FTV: clogged primary fuel filter, sticking Suction "
            "Control Valve (SCV) on the supply pump, or excessive injector return leak-off."
        ),
        "steps": [
            "Check live Commanded vs Actual Fuel Rail Pressure at idle and 2,500 RPM load.",
            "Inspect fuel filter housing for blockage or water contamination; replace cartridge if restricted.",
            "Measure SCV coil resistance at 20°C (spec: 1.9–2.3 Ω) and check for metal debris.",
            "Run 60-second injector back-leakage test (reject any injector > 35 mL/min)."
        ],
    },
    {
        "id": "TF-TURBO-029",
        "code": "P0299",
        "system": "Turbo & Intake",
        "title": "Turbocharger / VNT Underboost",
        "manual_section": "1GD-FTV 2.8L Repair Manual · p.218",
        "key_spec": "Peak Boost: 135–165 kPa | MAP Idle: 1.1–1.4 V",
        "symptoms": "Sluggish acceleration, black exhaust smoke, boost whistling noise, check engine light.",
        "content": (
            "DTC P0299 logs when boost pressure stays 30 kPa below target for 5 seconds. "
            "Inspect silicone intercooler outlet hose splits, loose clamps, carbon-seized VNT vanes, "
            "or faulty electric VNT stepper actuator linkage."
        ),
        "steps": [
            "Perform VNT Actuator Active Test and verify smooth 0%–100% linkage sweep.",
            "Smoke-test or pressure-test intercooler hoses and clamps at 150 kPa.",
            "Inspect and clean MAP sensor port and verify idle reading (1.1–1.4 V)."
        ],
    },
    {
        "id": "TF-DPF-044",
        "code": "P2463",
        "system": "Emissions / DPF",
        "title": "Diesel Particulate Filter Soot Accumulation",
        "manual_section": "BS6 Emissions Supplement · p.89",
        "key_spec": "Idle Diff Pressure: 0.5–2.2 kPa | Regen Temp: 580–650 °C",
        "symptoms": "DPF warning light flashing, reduced engine output, high fuel consumption.",
        "content": (
            "DTC P2463 indicates DPF particulate loading exceeded 140% from short-trip driving, "
            "cracked differential pressure sensor hoses, or a leaking 5th exhaust fuel injector. "
            "Do not run stationary regeneration if soot exceeds 200% or engine oil is diluted."
        ),
        "steps": [
            "Read DPF PM Accumulation % and Differential Pressure at idle (spec: 0.5–2.2 kPa).",
            "Inspect differential pressure rubber hoses for cracks or soot clogging.",
            "Check engine oil dipstick for diesel dilution before running forced regeneration."
        ],
    },
    {
        "id": "TF-EGR-051",
        "code": "P0401",
        "system": "Emissions / DPF",
        "title": "Exhaust Gas Recirculation Flow Insufficient",
        "manual_section": "1GD-FTV 2.8L Repair Manual · p.194",
        "key_spec": "EGR Lift: 0.0–5.5 mm | MAF Drop on Open: >= 3.5 g/s",
        "symptoms": "Rough idle, diesel knock under light throttle, MIL illuminated.",
        "content": (
            "DTC P0401 sets when MAF fails to drop during commanded EGR valve opening. "
            "Wet soot buildup inside the EGR cooler core and intake crossover pipe is the primary cause."
        ),
        "steps": [
            "Command EGR Active Test at idle and verify MAF drops by at least 3.5 g/s.",
            "Inspect EGR valve pintle movement and remove wet carbon from cooler passage.",
            "Reset EGR learned value in ECM after cleaning."
        ],
    },
    {
        "id": "TF-ABS-077",
        "code": "C1201",
        "system": "Braking & VSC",
        "title": "Engine Control System Malfunction (ABS/VSC Light)",
        "manual_section": "Chassis & 4x4 Brake Control · p.305",
        "key_spec": "Battery: 12.4–12.8 V | CAN Bus: 58–62 Ω",
        "symptoms": "VSC Off + Traction + Check Engine lights together, 4LO indicator flashing.",
        "content": (
            "DTC C1201 is a secondary Skid Control code triggered whenever the Engine ECM logs a powertrain fault. "
            "Always fix the primary Engine ECM code (such as P0087 or P0299) first rather than replacing ABS sensors."
        ),
        "steps": [
            "Scan all ECUs and record the primary Engine ECM P-code first.",
            "Check battery resting voltage (12.4–12.8 V) and alternator charging (13.6–14.4 V).",
            "Repair the primary engine fault and clear DTCs; C1201 will clear automatically."
        ],
    },
    {
        "id": "TF-TRANS-088",
        "code": "P0741",
        "system": "Transmission",
        "title": "Torque Converter Clutch Stuck Off (AC60F 6-Speed)",
        "manual_section": "AC60F Transmission Manual · p.267",
        "key_spec": "ATF WS Check Temp: 40–45 °C | SLU Coil: 5.0–5.6 Ω",
        "symptoms": "Highway shudder around 60–80 km/h, high transmission fluid temperature, flare.",
        "content": (
            "DTC P0741 logs when torque converter lock-up slip exceeds 120 RPM. "
            "Usually caused by degraded Toyota ATF WS fluid, incorrect fluid level, or sticking SLU linear solenoid."
        ),
        "steps": [
            "Verify ATF WS fluid level strictly at 40–45 °C pan temperature with engine idling in Park.",
            "Inspect ATF sample for dark burnt odor; replace fluid and strainer if oxidized.",
            "Test SLU lock-up solenoid coil resistance (5.0–5.6 Ω at 20°C)."
        ],
    },
]

STOP_WORDS = {
    "the", "a", "an", "is", "are", "in", "on", "at", "to", "for", "of", "and", "or",
    "with", "my", "toyota", "fortuner", "car", "when", "above", "below", "from", "has",
}

SYNONYMS = {
    "power": {"sluggish", "acceleration", "limp", "underboost", "rpm"},
    "fuel": {"rail", "p0087", "scv", "injector", "filter", "stall"},
    "turbo": {"boost", "underboost", "vnt", "intercooler", "p0299", "smoke"},
    "dpf": {"soot", "regeneration", "regen", "exhaust", "p2463", "warning"},
    "brake": {"abs", "vsc", "c1201", "4lo", "flashing", "traction"},
    "gear": {"transmission", "atf", "shudder", "slip", "p0741", "torque"},
}


def tokenize(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    return [w for w in words if len(w) > 1 and w not in STOP_WORDS]


def expand_tokens(tokens: list[str]) -> set[str]:
    expanded = set(tokens)
    for tok in tokens:
        for key, group in SYNONYMS.items():
            if tok == key or tok in group:
                expanded.add(key)
                expanded.update(group)
    return expanded


def chunk_text(text: str, chunk_size: int = 240, overlap: int = 40) -> list[str]:
    """Simple overlapping text chunker matching RAG preprocessing."""
    clean = " ".join((text or "").split())
    if not clean:
        return []
    size = max(100, int(chunk_size))
    ov = max(0, min(size - 30, int(overlap)))
    step = size - ov
    out = []
    for i in range(0, len(clean), step):
        part = clean[i : i + size].strip()
        if len(part) > 20:
            out.append(part)
        if i + size >= len(clean):
            break
    return out


def hybrid_search(query: str, corpus: list[dict] | None = None, top_k: int = 3) -> list[dict]:
    """Compute BM25 + semantic concept overlap and combine them."""
    docs = corpus if corpus is not None else MANUAL_CHUNKS
    q_tokens = tokenize(query)
    if not q_tokens or not docs:
        return []

    q_expanded = expand_tokens(q_tokens)
    doc_tokens = [
        tokenize(
            f"{d['id']} {d['code']} {d['system']} {d['title']} {d['symptoms']} {d['content']}"
        )
        for d in docs
    ]
    n_docs = len(docs)
    avgdl = sum(len(dt) for dt in doc_tokens) / max(1, n_docs)
    k1, b = 1.4, 0.75

    df = {qt: sum(1 for dt in doc_tokens if qt in dt) for qt in set(q_tokens)}

    results = []
    for d, dt in zip(docs, doc_tokens):
        tf = Counter(dt)
        bm25_raw = 0.0
        for qt in q_tokens:
            nq = df.get(qt, 0)
            idf = math.log(1.0 + (n_docs - nq + 0.5) / (nq + 0.5))
            freq = tf.get(qt, 0)
            if freq > 0:
                bm25_raw += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + b * len(dt) / avgdl)))
            if d["code"].lower() == qt:
                bm25_raw += 4.5

        doc_set = set(dt)
        overlap_count = len(q_expanded & doc_set)
        sem_raw = overlap_count / math.sqrt(max(1, len(q_expanded)) * max(1, len(doc_set)))
        results.append({"doc": d, "bm25_raw": bm25_raw, "sem_raw": sem_raw})

    max_bm25 = max([r["bm25_raw"] for r in results] + [0.001])
    max_sem = max([r["sem_raw"] for r in results] + [0.001])

    enriched = []
    for r in results:
        bm25 = round(min(0.99, r["bm25_raw"] / max_bm25), 2)
        semantic = round(min(0.99, r["sem_raw"] / max_sem), 2)
        score = round(0.55 * bm25 + 0.45 * semantic, 2)
        if bm25 > 0.08 or semantic > 0.15:
            enriched.append(
                {
                    "chunk": r["doc"],
                    "bm25": bm25,
                    "semantic": semantic,
                    "score": score,
                }
            )

    enriched.sort(key=lambda x: x["score"], reverse=True)
    return enriched[:top_k]


def generate_diagnosis(query: str, hits: list[dict]) -> dict:
    """
    Generate grounded troubleshooting answer.
    Uses OpenRouter Llama 3.3 70B if OPENROUTER_API_KEY is set, otherwise returns
    deterministic manual-grounded diagnosis.
    """
    if not hits:
        return {
            "mode": "local-rag",
            "summary": f"No Fortuner manual section matched '{query}'. Try a code like P0087, P0299, P2463, or C1201.",
            "steps": [],
            "primary_code": "N/A",
            "key_spec": "",
            "citation": "",
        }

    top = hits[0]["chunk"]
    answer = {
        "mode": "local-grounded-rag",
        "summary": top["content"],
        "steps": top["steps"],
        "primary_code": top["code"],
        "key_spec": top["key_spec"],
        "citation": f"{top['id']} · {top['manual_section']}",
    }

    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if api_key:
        context = "\n".join(
            f"[{h['chunk']['id']} | {h['chunk']['code']}] {h['chunk']['content']}" for h in hits
        )
        payload = json.dumps(
            {
                "model": "meta-llama/llama-3.3-70b-instruct",
                "messages": [
                    {
                        "role": "system",
                        "content": "You are Toyota Fortuner AutoAssist. Answer concisely using ONLY the provided manual chunks.",
                    },
                    {"role": "user", "content": f"Query: {query}\n\nManual:\n{context}"},
                ],
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://openrouter.ai/api/v1/chat/completions",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                llm_text = data["choices"][0]["message"]["content"].strip()
                if llm_text:
                    answer["mode"] = "openrouter-llama3.3-70b"
                    answer["summary"] = llm_text
        except (urllib.error.URLError, KeyError, ValueError, TimeoutError):
            pass

    return answer
