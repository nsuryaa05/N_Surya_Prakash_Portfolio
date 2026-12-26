"""
Toyota Fortuner AutoAssist — Simple Live Python Server & SQLite Database.
Run with: python3 app.py
"""

from __future__ import annotations

import hashlib
import json
import mimetypes
import os
import secrets
import sqlite3
from datetime import datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from rag_engine import MANUAL_CHUNKS, chunk_text, generate_diagnosis, hybrid_search

BASE_DIR = Path(__file__).resolve().parent
WEB_DIR = BASE_DIR / "web"
DB_PATH = BASE_DIR / "autoassist.db"
SCHEMA_PATH = BASE_DIR / "schema.sql"
PORT = int(os.environ.get("PORT", "8080"))

# In-memory OTP store for lightweight authentication demo
ACTIVE_OTPS: dict[str, str] = {}
DEMO_USERS = {
    "Technician": {"name": "Arjun Rao", "password_sha256": hashlib.sha256(b"Fortuner@2026").hexdigest()},
    "Workshop Manager": {"name": "Karthik Verma", "password_sha256": hashlib.sha256(b"Manager@2026").hexdigest()},
}


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with get_db() as conn:
        conn.executescript(schema_sql)

        if conn.execute("SELECT COUNT(*) FROM vehicles").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO vehicles (vin, reg_no, model_variant, odometer_km) VALUES (?, ?, ?, ?)",
                [
                    ("MBJAA3GS100482190", "AP-26-CZ-8891", "2025 Fortuner Legender 4x4 AT (1GD-FTV 2.8L)", 38420),
                    ("MBJAA3GS400391044", "TS-09-FX-2104", "2024 Fortuner GR-S 4x4 AT (1GD-FTV 2.8L)", 64110),
                    ("MBJAA3GS700274512", "KA-01-MN-7742", "2023 Fortuner 4x2 AT (1GD-FTV 2.8L)", 91850),
                ],
            )

        if conn.execute("SELECT COUNT(*) FROM fault_codes").fetchone()[0] == 0:
            conn.executemany(
                """
                INSERT INTO fault_codes (code, system_name, title, manual_section, symptoms, check_steps, key_spec)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        c["code"],
                        c["system"],
                        c["title"],
                        c["manual_section"],
                        c["symptoms"],
                        json.dumps(c["steps"]),
                        c["key_spec"],
                    )
                    for c in MANUAL_CHUNKS
                ],
            )

        if conn.execute("SELECT COUNT(*) FROM work_orders").fetchone()[0] == 0:
            now = datetime.now().strftime("%Y-%m-%d %H:%M")
            conn.executemany(
                """
                INSERT INTO work_orders (order_code, vin, dtc_code, issue_summary, estimated_inr, status, updated_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        "WO-101",
                        "MBJAA3GS100482190",
                        "P0087",
                        "Replace fuel filter cartridge and test SCV coil resistance.",
                        11800,
                        "Pending Approval",
                        "Arjun Rao (Technician)",
                        now,
                    ),
                    (
                        "WO-102",
                        "MBJAA3GS400391044",
                        "P2463",
                        "Inspect DPF differential hoses and run stationary regen.",
                        8400,
                        "Approved",
                        "Karthik Verma (Workshop Manager)",
                        now,
                    ),
                ],
            )


class AutoAssistHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        # Keep logs clean and readable
        print(f"[AutoAssist] {self.address_string()} - {format % args}")

    def send_json(self, status: int, payload: dict | list) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return {}

    def serve_static(self, rel_path: str) -> None:
        clean = rel_path.lstrip("/") or "index.html"
        target = (WEB_DIR / clean).resolve()
        if not str(target).startswith(str(WEB_DIR.resolve())) or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return
        ctype, _ = mimetypes.guess_type(str(target))
        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", f"{ctype or 'application/octet-stream'}; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self.send_json(HTTPStatus.OK, {"status": "ok", "app": "Toyota Fortuner AutoAssist"})
            return

        if path == "/api/bootstrap":
            with get_db() as conn:
                vehicles = [dict(r) for r in conn.execute("SELECT * FROM vehicles ORDER BY reg_no")]
                faults = [dict(r) for r in conn.execute("SELECT * FROM fault_codes ORDER BY code")]
                orders = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT w.*, v.reg_no, v.model_variant
                        FROM work_orders w
                        LEFT JOIN vehicles v ON v.vin = w.vin
                        ORDER BY w.id DESC
                        """
                    )
                ]
            self.send_json(HTTPStatus.OK, {"vehicles": vehicles, "fault_codes": faults, "work_orders": orders})
            return

        self.serve_static(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        data = self.read_json()

        if path == "/api/troubleshoot":
            query = str(data.get("query", "")).strip()
            if not query:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Please enter a symptom or fault code."})
                return
            hits = hybrid_search(query, MANUAL_CHUNKS, top_k=3)
            diagnosis = generate_diagnosis(query, hits)
            self.send_json(HTTPStatus.OK, {"query": query, "hits": hits, "diagnosis": diagnosis})
            return

        if path == "/api/chunk-preview":
            text = str(data.get("text", "")).strip()
            chunks = chunk_text(text, data.get("chunk_size", 240), data.get("overlap", 40))
            self.send_json(HTTPStatus.OK, {"chunks": chunks, "count": len(chunks)})
            return

        if path == "/api/work-orders":
            vin = str(data.get("vin", "")).strip()
            dtc = str(data.get("dtc_code", "DIAG")).strip().upper() or "DIAG"
            summary = str(data.get("issue_summary", "")).strip()
            est = int(data.get("estimated_inr", 8500) or 8500)
            role = str(data.get("role", "Technician"))
            if not vin or not summary:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Vehicle and summary are required."})
                return
            user_label = f"{DEMO_USERS.get(role, DEMO_USERS['Technician'])['name']} ({role})"
            now = datetime.now().strftime("%Y-%m-%d %H:%M")
            with get_db() as conn:
                next_num = conn.execute("SELECT COALESCE(MAX(id), 0) + 101 FROM work_orders").fetchone()[0]
                order_code = f"WO-{next_num}"
                conn.execute(
                    """
                    INSERT INTO work_orders (order_code, vin, dtc_code, issue_summary, estimated_inr, status, updated_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (order_code, vin, dtc, summary, est, "Pending Approval", user_label, now),
                )
            self.send_json(HTTPStatus.CREATED, {"order_code": order_code, "status": "Pending Approval"})
            return

        if path == "/api/work-orders/status":
            order_code = str(data.get("order_code", "")).strip()
            new_status = str(data.get("status", "")).strip()
            role = str(data.get("role", "Technician"))
            if new_status == "Approved" and role != "Workshop Manager":
                self.send_json(HTTPStatus.FORBIDDEN, {"error": "Only Workshop Manager can approve repair estimates."})
                return
            if not order_code or new_status not in {"Pending Approval", "Approved", "Completed"}:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid order code or status."})
                return
            user_label = f"{DEMO_USERS.get(role, DEMO_USERS['Technician'])['name']} ({role})"
            with get_db() as conn:
                conn.execute(
                    "UPDATE work_orders SET status = ?, updated_by = ? WHERE order_code = ?",
                    (new_status, user_label, order_code),
                )
            self.send_json(HTTPStatus.OK, {"order_code": order_code, "status": new_status})
            return

        if path == "/api/auth/request-otp":
            role = str(data.get("role", "Technician"))
            otp = f"{secrets.randbelow(900000) + 100000}"
            ACTIVE_OTPS[role] = otp
            self.send_json(HTTPStatus.OK, {"role": role, "demo_otp": otp})
            return

        if path == "/api/auth/verify-otp":
            role = str(data.get("role", "Technician"))
            otp = str(data.get("otp", "")).strip()
            if ACTIVE_OTPS.get(role) != otp:
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid OTP. Request a fresh 6-digit OTP."})
                return
            ACTIVE_OTPS.pop(role, None)
            user = DEMO_USERS.get(role, DEMO_USERS["Technician"])
            self.send_json(HTTPStatus.OK, {"authenticated": True, "role": role, "name": user["name"]})
            return

        self.send_error(HTTPStatus.NOT_FOUND, "Unknown API endpoint")


def main() -> None:
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), AutoAssistHandler)
    print(f"Toyota Fortuner AutoAssist running at http://localhost:{PORT}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
