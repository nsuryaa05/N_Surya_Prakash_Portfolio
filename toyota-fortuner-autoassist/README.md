# Toyota Fortuner AutoAssist (Simple Python + RAG Project)

A clean, lightweight implementation of **Toyota Fortuner AutoAssist — AI-Troubleshooting System** built with Python 3 standard library (`http.server` + `sqlite3`), a Hybrid RAG engine (BM25 + concept similarity + optional OpenRouter Llama 3.3 70B), OTP role authentication, fault-code lookup, and persistent SQLite work orders.

## Structure
- `app.py` — HTTP server, REST API endpoints (`/api/bootstrap`, `/api/troubleshoot`, `/api/work-orders`, `/api/auth/*`), and SQLite initialization.
- `rag_engine.py` — Hybrid BM25 + semantic scoring engine, text chunker, and Fortuner `1GD-FTV` diagnostic knowledge base.
- `schema.sql` — SQL schema (`vehicles`, `fault_codes`, `work_orders`).
- `web/` — Single-page HTML/CSS/JS client interface.

## Run Locally
```bash
cd toyota-fortuner-autoassist
python3 app.py
```
Then open http://localhost:8080/

Optional OpenRouter Llama 3.3 70B synthesis:
```bash
export OPENROUTER_API_KEY="your-key"
python3 app.py
```
