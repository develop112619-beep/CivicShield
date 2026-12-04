from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from contextlib import contextmanager
import hashlib, hmac, secrets, sqlite3, json, os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "civicshield.db"
STATIC_DIR = ROOT / "static"
DATABASE_URL = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL")
if DATABASE_URL and DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql://" + DATABASE_URL[len("postgres://"):]
if os.getenv("VERCEL") and not DATABASE_URL:
    raise RuntimeError("Set DATABASE_URL or POSTGRES_URL to a persistent PostgreSQL database for Vercel.")
CURRENT_TIMESTAMP_SQL = "CAST(CURRENT_TIMESTAMP AS TEXT)"
app = FastAPI(title="CivicShield API", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

if DATABASE_URL:
    import psycopg
    from psycopg.rows import dict_row

    INTEGRITY_ERROR = psycopg.IntegrityError

    class PostgresConnection:
        def __init__(self):
            self.connection = psycopg.connect(DATABASE_URL, row_factory=dict_row)

        def __enter__(self):
            self.connection.__enter__()
            return self

        def __exit__(self, exception_type, exception, traceback):
            try:
                return self.connection.__exit__(exception_type, exception, traceback)
            finally:
                self.connection.close()

        def close(self):
            self.connection.close()

        def execute(self, query, params=()):
            return self.connection.execute(query.replace("?", "%s"), params)

        def executemany(self, query, params):
            return self.connection.executemany(query.replace("?", "%s"), params)
else:
    INTEGRITY_ERROR = sqlite3.IntegrityError

@contextmanager
def conn():
    if DATABASE_URL:
        connection = PostgresConnection()
    else:
        connection = sqlite3.connect(DB)
        connection.row_factory = sqlite3.Row
    try:
        with connection as database:
            yield database
    finally:
        connection.close()

def init_db():
    with conn() as c:
        if DATABASE_URL:
            schema = [
                """CREATE TABLE IF NOT EXISTS users(
                    id BIGSERIAL PRIMARY KEY, name TEXT, email TEXT UNIQUE, password_hash TEXT, role TEXT,
                    company TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
                    registration_number TEXT NOT NULL DEFAULT '')""",
                """CREATE TABLE IF NOT EXISTS applications(
                    id TEXT PRIMARY KEY, name TEXT, constructor TEXT, zone TEXT, status TEXT, floors INTEGER,
                    area INTEGER, address TEXT, updated TEXT, details_json TEXT NOT NULL DEFAULT '{}')""",
                """CREATE TABLE IF NOT EXISTS reports(
                    id TEXT PRIMARY KEY, building TEXT, description TEXT, risk INTEGER, priority TEXT,
                    status TEXT, created TEXT, reporter_email TEXT NOT NULL DEFAULT '',
                    reward_points INTEGER NOT NULL DEFAULT 0, reward_issued INTEGER NOT NULL DEFAULT 0)""",
                """CREATE TABLE IF NOT EXISTS audit(
                    id BIGSERIAL PRIMARY KEY, action TEXT, actor TEXT, target TEXT, created TEXT)""",
                """CREATE TABLE IF NOT EXISTS application_documents(
                    id BIGSERIAL PRIMARY KEY, application_id TEXT, name TEXT, file_name TEXT, file_size INTEGER)""",
                """CREATE TABLE IF NOT EXISTS citizen_rewards(
                    email TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0)""",
                """CREATE TABLE IF NOT EXISTS reward_ledger(
                    id BIGSERIAL PRIMARY KEY, report_id TEXT UNIQUE, email TEXT NOT NULL,
                    points INTEGER NOT NULL, created TEXT NOT NULL)""",
                """CREATE TABLE IF NOT EXISTS reward_vouchers(
                    code TEXT PRIMARY KEY, email TEXT NOT NULL, service TEXT NOT NULL, points INTEGER NOT NULL,
                    amount_rupees INTEGER NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL)""",
                "CREATE TABLE IF NOT EXISTS counters(name TEXT PRIMARY KEY, value INTEGER NOT NULL)",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS company TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS registration_number TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE applications ADD COLUMN IF NOT EXISTS details_json TEXT NOT NULL DEFAULT '{}'",
                "ALTER TABLE reports ADD COLUMN IF NOT EXISTS reporter_email TEXT NOT NULL DEFAULT ''",
                "ALTER TABLE reports ADD COLUMN IF NOT EXISTS reward_points INTEGER NOT NULL DEFAULT 0",
                "ALTER TABLE reports ADD COLUMN IF NOT EXISTS reward_issued INTEGER NOT NULL DEFAULT 0",
            ]
            for statement in schema:
                c.execute(statement)
        else:
            c.executescript("""
            CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password_hash TEXT, role TEXT);
            CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY, name TEXT, constructor TEXT, zone TEXT, status TEXT, floors INTEGER, area INTEGER, address TEXT, updated TEXT);
            CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, building TEXT, description TEXT, risk INTEGER, priority TEXT, status TEXT, created TEXT);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, actor TEXT, target TEXT, created TEXT);
            CREATE TABLE IF NOT EXISTS application_documents(id INTEGER PRIMARY KEY AUTOINCREMENT, application_id TEXT, name TEXT, file_name TEXT, file_size INTEGER);
            CREATE TABLE IF NOT EXISTS citizen_rewards(email TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS reward_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, report_id TEXT UNIQUE, email TEXT NOT NULL, points INTEGER NOT NULL, created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS reward_vouchers(code TEXT PRIMARY KEY, email TEXT NOT NULL, service TEXT NOT NULL, points INTEGER NOT NULL, amount_rupees INTEGER NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS counters(name TEXT PRIMARY KEY, value INTEGER NOT NULL);
            """)
            user_columns = {row["name"] for row in c.execute("PRAGMA table_info(users)").fetchall()}
            for column in ("company", "phone", "registration_number"):
                if column not in user_columns:
                    c.execute(f"ALTER TABLE users ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
            columns = {row["name"] for row in c.execute("PRAGMA table_info(applications)").fetchall()}
            if "details_json" not in columns:
                c.execute("ALTER TABLE applications ADD COLUMN details_json TEXT NOT NULL DEFAULT '{}'")
            report_columns = {row["name"] for row in c.execute("PRAGMA table_info(reports)").fetchall()}
            for column, definition in (
                ("reporter_email", "TEXT NOT NULL DEFAULT ''"),
                ("reward_points", "INTEGER NOT NULL DEFAULT 0"),
                ("reward_issued", "INTEGER NOT NULL DEFAULT 0"),
            ):
                if column not in report_columns:
                    c.execute(f"ALTER TABLE reports ADD COLUMN {column} {definition}")
        c.execute("UPDATE users SET company=name WHERE company='' AND role='constructor'")
        if c.execute("SELECT COUNT(*) AS count FROM users").fetchone()["count"] == 0:
            users = [
                ("Arjun Mehta","inspector@civicshield.gov","inspector","inspector","","",""),
                ("ABC Builders","builder@greenbuild.com","builder","constructor","ABC Builders","",""),
                ("Citizen","citizen@example.com","citizen","public","","",""),
            ]
            c.executemany("INSERT INTO users(name,email,password_hash,role,company,phone,registration_number) VALUES(?,?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING",
                [(n,e,hashlib.sha256(p.encode()).hexdigest(),r,company,phone,registration)
                 for n,e,p,r,company,phone,registration in users])
        if c.execute("SELECT COUNT(*) AS count FROM applications").fetchone()["count"] == 0:
            sample_applications = [
                ("CS-2026-1842","Green Residency","ABC Builders","Zone 4","Under Review",4,8500,"Lakeview Road, Ward 12","04 Dec 2026",{"surveyNumber":"74/14","plotNumber":"Plot 18A"}),
                ("CS-2026-1838","Sanjay Heights","UrbanAxis Ltd.","Zone 2","Submitted",6,11200,"Central Avenue, Ward 6","03 Dec 2026",{"surveyNumber":"22/6B","plotNumber":"Plot 22B"}),
                ("CS-2026-1829","Nirmal Plaza","Nirmal Constructions","Zone 4","Correction Required",3,6200,"Riverside Lane, Ward 11","02 Dec 2026",{"surveyNumber":"41/3","plotNumber":"Plot 12"}),
                ("CS-2026-1804","Cedar Business Park","Cedar Infra","Zone 7","Approved",8,24000,"Market Road, Ward 19","01 Dec 2026",{"surveyNumber":"19/7A","plotNumber":"Plot 7A"}),
            ]
            c.executemany(
                "INSERT INTO applications(id,name,constructor,zone,status,floors,area,address,updated,details_json) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
                [(row[0],*row[1:9],json.dumps(row[9])) for row in sample_applications])
        sample_survey_numbers = {
            "CS-2026-1842": {"surveyNumber":"74/14","plotNumber":"Plot 18A"},
            "CS-2026-1838": {"surveyNumber":"22/6B","plotNumber":"Plot 22B"},
            "CS-2026-1829": {"surveyNumber":"41/3","plotNumber":"Plot 12"},
            "CS-2026-1804": {"surveyNumber":"19/7A","plotNumber":"Plot 7A"},
        }
        for application_id, details in sample_survey_numbers.items():
            c.execute(
                "UPDATE applications SET details_json=? WHERE id=? AND details_json IN ('{}','')",
                (json.dumps(details), application_id))
        for application_id, old_date, new_date in (
            ("CS-2026-1842","12 Dec 2026","04 Dec 2026"),
            ("CS-2026-1838","11 Dec 2026","03 Dec 2026"),
            ("CS-2026-1829","09 Dec 2026","02 Dec 2026"),
            ("CS-2026-1804","28 Nov 2026","01 Dec 2026"),
        ):
            c.execute("UPDATE applications SET updated=? WHERE id=? AND updated=?",
                      (new_date, application_id, old_date))
        if c.execute("SELECT COUNT(*) AS count FROM reports").fetchone()["count"] == 0:
            c.executemany("INSERT INTO reports(id,building,description,risk,priority,status,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING", [
                ("RPT-7781","Green Residency","Possible additional structure observed near the east elevation.",84,"High","New","04 Dec 2026"),
                ("RPT-7712","Cedar Business Park","Dust and debris blocking the public drain.",58,"Medium","Under Review","03 Dec 2026"),
            ])
        c.execute("UPDATE reports SET created='04 Dec 2026' WHERE id='RPT-7781' AND created='12 Dec 2026'")
        c.execute("UPDATE reports SET created='03 Dec 2026' WHERE id='RPT-7712' AND created='10 Dec 2026'")
        application_ids = c.execute("SELECT id FROM applications WHERE id LIKE 'CS-2026-%'").fetchall()
        application_sequence = max(
            [int(row["id"].rsplit("-", 1)[-1]) for row in application_ids] or [1842])
        report_ids = c.execute("SELECT id FROM reports WHERE id LIKE 'RPT-%'").fetchall()
        report_sequence = max([int(row["id"].rsplit("-", 1)[-1]) for row in report_ids] or [7781])
        c.execute("INSERT INTO counters(name,value) VALUES(?,?) ON CONFLICT(name) DO NOTHING",
                  ("application", application_sequence))
        c.execute("INSERT INTO counters(name,value) VALUES(?,?) ON CONFLICT(name) DO NOTHING",
                  ("report", report_sequence))

init_db()

class Login(BaseModel):
    email: str
    password: str
    role: str

class Registration(BaseModel):
    name: str
    company: str
    email: str
    phone: str
    password: str
    registration_number: str = ""

class Decision(BaseModel):
    decision: str
    remarks: str = ""
    actor: str = "Arjun Mehta"

class ApplicationSubmission(BaseModel):
    name: str
    constructor: str = "ABC Builders"
    zone: str = "Zone 4"
    floors: int = 1
    area: int = 0
    address: str = ""
    details: dict = Field(default_factory=dict)
    documents: list[dict] = Field(default_factory=list)

@app.post("/api/auth/login")
def login(data: Login):
    with conn() as c:
        user = c.execute("SELECT * FROM users WHERE email=? AND role=?", (data.email,data.role)).fetchone()
    if not user:
        raise HTTPException(401, "Invalid credentials")
    stored = user["password_hash"]
    if stored.startswith("pbkdf2_sha256$"):
        _, salt, encoded = stored.split("$", 2)
        candidate = hashlib.pbkdf2_hmac("sha256", data.password.encode(), bytes.fromhex(salt), 310000).hex()
        valid = hmac.compare_digest(candidate, encoded)
    else:
        valid = hmac.compare_digest(hashlib.sha256(data.password.encode()).hexdigest(), stored)
        if valid:
            salt = secrets.token_bytes(16)
            encoded = hashlib.pbkdf2_hmac("sha256", data.password.encode(), salt, 310000).hex()
            with conn() as c:
                c.execute("UPDATE users SET password_hash=? WHERE id=?",
                          (f"pbkdf2_sha256${salt.hex()}${encoded}", user["id"]))
    if not valid:
        raise HTTPException(401, "Invalid credentials")
    return {"ok": True, "name": user["name"], "company": user["company"],
            "role": user["role"], "email": user["email"]}

@app.post("/api/auth/register")
def register(data: Registration):
    if not data.company.strip():
        raise HTTPException(422, "Company or organization is required")
    if len(data.password) < 8:
        raise HTTPException(422, "Password must be at least 8 characters")
    salt = secrets.token_bytes(16)
    encoded = hashlib.pbkdf2_hmac("sha256", data.password.encode(), salt, 310000).hex()
    password_hash = f"pbkdf2_sha256${salt.hex()}${encoded}"
    with conn() as c:
        try:
            c.execute(
                "INSERT INTO users(name,email,password_hash,role,company,phone,registration_number) VALUES(?,?,?,'constructor',?,?,?)",
                (data.name.strip() or data.company.strip(),data.email,password_hash,
                 data.company.strip(),data.phone.strip(),data.registration_number.strip()))
        except INTEGRITY_ERROR:
            raise HTTPException(409, "An account with this email already exists")
        c.execute(f"INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                  ("Constructor account registered",data.company,data.email))
    return {"ok":True,"name":data.name.strip() or data.company.strip(),"company":data.company.strip(),
            "role":"constructor","email":data.email}

@app.get("/api/inspector/dashboard")
def dashboard():
    with conn() as c:
        apps = [dict(r) for r in c.execute("SELECT * FROM applications").fetchall()]
        reports = [dict(r) for r in c.execute("SELECT * FROM reports").fetchall()]
    pending_statuses = {"Submitted", "Under Review"}
    resolved_report_statuses = {"Verified Issue", "No Violation"}
    return {"applications": apps, "reports": reports,
            "metrics":{
                "pending":sum(1 for row in apps if row["status"] in pending_statuses),
                "reviews":sum(1 for row in apps if row["status"] == "Under Review"),
                "reports":sum(1 for row in reports if row["status"] not in resolved_report_statuses),
                "high_priority_reports":sum(1 for row in reports if row["priority"] == "High" and row["status"] not in resolved_report_statuses),
                "watch":sum(1 for row in apps if row["status"] == "Approved"),
            }}

@app.get("/api/inspector/applications")
def applications():
    with conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM applications ORDER BY id DESC").fetchall()]

@app.get("/api/constructor/applications")
def constructor_applications(company: str):
    with conn() as c:
        rows = c.execute("SELECT * FROM applications WHERE constructor=? ORDER BY updated DESC",
                         (company,)).fetchall()
    return [dict(row) for row in rows]

@app.post("/api/constructor/applications")
def create_constructor_application(data: ApplicationSubmission):
    if not data.name.strip():
        raise HTTPException(422, "Project name is required")
    if data.floors < 1 or data.area < 1:
        raise HTTPException(422, "Floors and building area must be positive")
    with conn() as c:
        sequence_row = c.execute(
            "UPDATE counters SET value=value+1 WHERE name='application' RETURNING value").fetchone()
        if not sequence_row:
            raise RuntimeError("Application ID counter is not initialized.")
        sequence = sequence_row["value"]
        application_id = f"CS-2026-{sequence}"
        c.execute(
            f"INSERT INTO applications(id,name,constructor,zone,status,floors,area,address,updated,details_json) VALUES(?,?,?,?,?,?,?,?,{CURRENT_TIMESTAMP_SQL},?)",
            (application_id, data.name.strip(), data.constructor, data.zone, "Draft",
             data.floors, data.area, data.address, json.dumps(data.details)))
        c.executemany(
            "INSERT INTO application_documents(application_id,name,file_name,file_size) VALUES(?,?,?,?)",
            [(application_id, doc.get("name", "Supporting document"), doc.get("fileName", ""),
              doc.get("size", 0)) for doc in data.documents])
        c.execute(f"INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                  ("Draft created", data.constructor, application_id))
    return {"ok": True, "id": application_id, "status": "Draft"}

@app.put("/api/constructor/applications/{application_id}")
def update_constructor_application(application_id: str, data: ApplicationSubmission):
    with conn() as c:
        row = c.execute("SELECT status FROM applications WHERE id=?", (application_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Application not found")
        if row["status"] not in {"Draft", "Correction Required"}:
            raise HTTPException(409, "Only draft or correction-required applications can be edited")
        c.execute(
            f"UPDATE applications SET name=?,zone=?,floors=?,area=?,address=?,details_json=?,updated={CURRENT_TIMESTAMP_SQL} WHERE id=?",
            (data.name.strip(), data.zone, data.floors, data.area, data.address,
             json.dumps(data.details), application_id))
        c.execute("DELETE FROM application_documents WHERE application_id=?", (application_id,))
        c.executemany(
            "INSERT INTO application_documents(application_id,name,file_name,file_size) VALUES(?,?,?,?)",
            [(application_id, doc.get("name", "Supporting document"), doc.get("fileName", ""),
              doc.get("size", 0)) for doc in data.documents])
    return {"ok": True, "id": application_id, "status": row["status"]}

@app.get("/api/constructor/applications/{application_id}")
def get_constructor_application(application_id: str):
    with conn() as c:
        row = c.execute("SELECT * FROM applications WHERE id=?", (application_id,)).fetchone()
        documents = c.execute("SELECT name,file_name,file_size FROM application_documents WHERE application_id=?",
                              (application_id,)).fetchall()
    if not row:
        raise HTTPException(404, "Application not found")
    result = dict(row)
    result["details"] = json.loads(result.pop("details_json", "{}"))
    result["documents"] = [dict(doc) for doc in documents]
    return result

@app.post("/api/constructor/applications/{application_id}/submit")
def submit_constructor_application(application_id: str):
    with conn() as c:
        row = c.execute("SELECT id FROM applications WHERE id=?", (application_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Application not found")
        c.execute(f"UPDATE applications SET status='Under Review',updated={CURRENT_TIMESTAMP_SQL} WHERE id=?",
                  (application_id,))
        c.execute(f"INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                  ("Application submitted", "ABC Builders", application_id))
    return {"ok": True, "id": application_id, "status": "Under Review"}

@app.get("/api/inspector/applications/{application_id}")
def application(application_id: str):
    with conn() as c:
        row = c.execute("SELECT * FROM applications WHERE id=?", (application_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Application not found")
    return dict(row)

@app.post("/api/inspector/applications/{application_id}/decision")
def decision(application_id: str, data: Decision):
    allowed = {"Approve":"Approved","Reject":"Rejected","Correction":"Correction Required"}
    if data.decision not in allowed:
        raise HTTPException(400, "Invalid decision")
    with conn() as c:
        row = c.execute("SELECT id FROM applications WHERE id=?", (application_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Application not found")
        c.execute(f"UPDATE applications SET status=?,updated={CURRENT_TIMESTAMP_SQL} WHERE id=?",
                  (allowed[data.decision], application_id))
        c.execute(f"INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                   (data.decision,data.actor,application_id))
    return {"ok": True, "status": allowed[data.decision]}

@app.get("/api/public/buildings")
def buildings():
    with conn() as c:
        rows = c.execute(
            "SELECT id,name,zone,status,floors,area,address,updated,details_json FROM applications WHERE status='Approved' ORDER BY updated DESC"
        ).fetchall()
    result = []
    for row in rows:
        building = dict(row)
        details = json.loads(building.pop("details_json", "{}") or "{}")
        building["survey_number"] = details.get("surveyNumber") or details.get("survey_number") or "Not provided"
        result.append(building)
    if not result:
        return [{"id":"CS-2026-1804","name":"Cedar Business Park","zone":"Zone 7","status":"Approved","floors":8,"area":24000,"address":"Market Road, Ward 19","updated":"01 Dec 2026","survey_number":"19/7A"}]
    return result

@app.get("/api/public/reports/{report_id}")
def report(report_id: str):
    with conn() as c:
        row = c.execute(
            "SELECT id,building,description,risk,priority,status,created,reward_points,reward_issued FROM reports WHERE id=?",
            (report_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Report not found")
    return dict(row)

class PublicReport(BaseModel):
    building: str
    description: str
    reporter_email: str

@app.post("/api/public/reports")
def create_report(data: PublicReport):
    reporter_email = data.reporter_email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", reporter_email):
        raise HTTPException(422, "A valid email is required to receive verified-report credits")
    with conn() as c:
        sequence_row = c.execute(
            "UPDATE counters SET value=value+1 WHERE name='report' RETURNING value").fetchone()
        if not sequence_row:
            raise RuntimeError("Report ID counter is not initialized.")
        sequence = sequence_row["value"]
        report_id = f"RPT-{sequence}"
        c.execute(
            f"INSERT INTO reports(id,building,description,risk,priority,status,created,reporter_email) VALUES(?,?,?,?,?,?,{CURRENT_TIMESTAMP_SQL},?)",
            (report_id,data.building.strip(),data.description.strip(),84,"High","New",reporter_email))
        c.execute(f"INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                  ("Citizen report received", "Public", report_id))
    return {"id": report_id, "risk":84, "priority":"High",
            "message":"Potential issue detected — inspector verification required.",
            "reward_message":"Credits are issued only after an inspector verifies the report."}

class ReportDecision(BaseModel):
    status: str
    actor: str = "Arjun Mehta"

@app.post("/api/inspector/reports/{report_id}/decision")
def decide_report(report_id: str, data: ReportDecision):
    allowed = {"Verified Issue", "No Violation", "Field Inspection Scheduled"}
    if data.status not in allowed:
        raise HTTPException(400, "Invalid report action")
    with conn() as c:
        row = c.execute("SELECT id,reporter_email,reward_issued FROM reports WHERE id=?",
                        (report_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Report not found")
        c.execute("UPDATE reports SET status=? WHERE id=?", (data.status, report_id))
        points_awarded = 0
        if data.status == "Verified Issue" and row["reporter_email"] and not row["reward_issued"]:
            points_awarded = 100
            email = row["reporter_email"]
            c.execute(
                "INSERT INTO citizen_rewards(email,points) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET points=points+excluded.points",
                (email,points_awarded))
            c.execute(f"INSERT INTO reward_ledger(report_id,email,points,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                      (report_id,email,points_awarded))
            c.execute("UPDATE reports SET reward_issued=1,reward_points=? WHERE id=?",
                      (points_awarded,report_id))
        c.execute(f"INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                  (data.status, data.actor, report_id))
        balance_row = c.execute("SELECT points FROM citizen_rewards WHERE email=?",
                                 (row["reporter_email"],)).fetchone() if row["reporter_email"] else None
    return {"ok": True, "status": data.status, "pointsAwarded": points_awarded,
            "pointsBalance": balance_row["points"] if balance_row else 0}

@app.get("/api/public/rewards/{email}")
def get_rewards(email: str):
    email = email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Enter a valid email address")
    with conn() as c:
        balance = c.execute("SELECT points FROM citizen_rewards WHERE email=?", (email,)).fetchone()
        ledger = c.execute(
            "SELECT report_id,points,created FROM reward_ledger WHERE email=? ORDER BY id DESC",
            (email,)).fetchall()
        vouchers = c.execute(
            "SELECT code,service,points,amount_rupees,status,created FROM reward_vouchers WHERE email=? ORDER BY created DESC",
            (email,)).fetchall()
    return {"email":email,"points":balance["points"] if balance else 0,
            "pointsPerVerifiedReport":100,"pointsPerRupee":10,
            "ledger":[dict(row) for row in ledger],"vouchers":[dict(row) for row in vouchers]}

class VoucherRedemption(BaseModel):
    points: int
    service: str

@app.post("/api/public/rewards/{email}/redeem")
def redeem_reward(email: str, data: VoucherRedemption):
    email = email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Enter a valid email address")
    services = {"Electricity","Water","Gas","Other utility"}
    if data.service not in services:
        raise HTTPException(400,"Choose a supported utility service")
    if data.points < 100 or data.points % 100 != 0:
        raise HTTPException(400,"Redeem points in multiples of 100 (minimum 100)")
    code = f"CS-{secrets.token_hex(4).upper()}"
    with conn() as c:
        result = c.execute("UPDATE citizen_rewards SET points=points-? WHERE email=? AND points>=?",
                           (data.points,email,data.points))
        if result.rowcount != 1:
            raise HTTPException(409,"Not enough points for this voucher")
        amount_rupees = data.points // 10
        c.execute(
            f"INSERT INTO reward_vouchers(code,email,service,points,amount_rupees,status,created) VALUES(?,?,?,?,?,'Available',{CURRENT_TIMESTAMP_SQL})",
            (code,email,data.service,data.points,amount_rupees))
        c.execute(f"INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,{CURRENT_TIMESTAMP_SQL})",
                  ("Utility voucher issued",email,code))
        balance = c.execute("SELECT points FROM citizen_rewards WHERE email=?",(email,)).fetchone()["points"]
    return {"ok":True,"code":code,"service":data.service,"points":data.points,
            "amountRupees":amount_rupees,"balance":balance,
            "message":"Demo voucher created; utility-provider billing is not connected."}

@app.get("/api/audit-logs")
def audit():
    with conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM audit ORDER BY id DESC LIMIT 50").fetchall()]

app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static")
