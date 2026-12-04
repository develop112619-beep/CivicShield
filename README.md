# CivicShield

CivicShield is a role-based construction monitoring prototype with inspector, constructor, and public/citizen interfaces.

The bundled building, address, survey-number, application, and report records are illustrative demo data for presentations; they are not verified municipal records. Replace them with authorized data before official use. The public directory supports search by building name, address, project ID, zone, and survey number.

Constructor project lists and status totals are stored in SQLite and scoped to the registered company. Citizen reports require a contact email for reward tracking. Inspectors can award 100 demo credits only after recording **Verified Issue**; 100 credits create a ₹10 sample voucher for electricity, water, gas, or other utility bills. This is a prototype reward ledger only—there is no real utility-provider or bill-payment integration.

## Run

```powershell
python -m pip install -r backend\requirements.txt
python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000`.

Demo accounts:

- Inspector: `inspector@civicshield.gov` / `inspector`
- Constructor: `builder@greenbuild.com` / `builder`
- Citizen: `citizen@example.com` / `citizen`
