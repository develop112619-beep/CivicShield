# CivicShield

CivicShield is a role-based construction monitoring prototype with inspector, constructor, and public/citizen interfaces.

The bundled building, address, survey-number, application, and report records are illustrative demo data for presentations; they are not verified municipal records. Replace them with authorized data before official use. The public directory supports search by building name, address, project ID, zone, and survey number.

Constructor project lists and status totals are stored in the database and scoped to the registered company. Citizen reports require a contact email for reward tracking. Inspectors can award 100 demo credits only after recording **Verified Issue**; 100 credits create a ₹10 sample voucher for electricity, water, gas, or other utility bills. This is a prototype reward ledger only—there is no real utility-provider or bill-payment integration.

## Run

```powershell
python -m pip install -r requirements.txt
python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000`.

Without a database URL, the app uses local SQLite. The SQLite database is for local development only.

## Deploy on Vercel

The root `pyproject.toml` points Vercel to the FastAPI app, and the frontend is in `static/`. Import the repository in Vercel using the repository root as the project root.

Before deploying, add `DATABASE_URL` (or `POSTGRES_URL`) in the Vercel project’s Environment Variables. Use a persistent PostgreSQL connection string from your database provider. Do not commit the connection string or put it in a source file. Vercel’s serverless filesystem is not persistent, so SQLite writes will not work reliably there.

The API creates its tables and demo seed rows when it first connects to an empty database. Use separate database URLs for production and preview environments.

Demo accounts:

- Inspector: `inspector@civicshield.gov` / `inspector`
- Constructor: `builder@greenbuild.com` / `builder`
- Citizen: `citizen@example.com` / `citizen`
