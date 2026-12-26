-- Toyota Fortuner AutoAssist — Database Schema (SQLite / MySQL compatible)

CREATE TABLE IF NOT EXISTS vehicles (
    vin TEXT PRIMARY KEY,
    reg_no TEXT NOT NULL,
    model_variant TEXT NOT NULL,
    odometer_km INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS fault_codes (
    code TEXT PRIMARY KEY,
    system_name TEXT NOT NULL,
    title TEXT NOT NULL,
    manual_section TEXT NOT NULL,
    symptoms TEXT NOT NULL,
    check_steps TEXT NOT NULL,
    key_spec TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL UNIQUE,
    vin TEXT NOT NULL,
    dtc_code TEXT NOT NULL,
    issue_summary TEXT NOT NULL,
    estimated_inr INTEGER NOT NULL DEFAULT 8500,
    status TEXT NOT NULL DEFAULT 'Pending Approval',
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL
);
