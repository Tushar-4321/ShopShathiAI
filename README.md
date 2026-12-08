# ShopSaathi AI

An AI-assisted business management MVP for small businesses. It includes a React dashboard, Express REST API, MySQL persistence, inventory-aware sales recording, expense and customer management, and an optional Gemini-powered assistant.

## Important project status and scope

This bundle is a **single-business demo/MVP**, not a production-ready multi-tenant SaaS. It uses a fixed demo business ID (`1`) and does not include user authentication or authorization. Do not expose real customer/business data or claim secure multi-user isolation until authentication and authorization are implemented and tested.

The AI endpoint sends a small aggregate business snapshot and low-stock/best-selling product data to Gemini when a server-side `GEMINI_API_KEY` is configured. Without a key, it returns a clearly labelled database summary, not generated AI.

## Stack

- React + Vite
- Node.js + Express
- MySQL 8.4
- Google Gemini API (optional)
- Docker / Google Cloud Run deployment files

## Run locally with Docker

Requirements: Docker Engine and Docker Compose.

From the repository root:

```bash
docker compose up --build -d
```

Apply the schema:

```bash
docker exec -i shopsaathi-db mysql -uroot -pshopsaathi_local_password < database/schema.sql
```

Start the frontend locally in another terminal:

```bash
cd client
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The API runs on `http://localhost:8080`.

For local development without Docker Compose, create `server/.env` from `server/.env.example`, install dependencies in root and workspaces, and run `npm run dev` from the repository root. Ensure MySQL is running and the schema has been applied.

## Seed/demo data

The schema creates a demo business. Add products, customers, sales and expenses through the UI. The app does not automatically insert fake transactions. Any records you add are real records in your local demo database.

## Gemini configuration

Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` as environment variables on the backend only. Never place this key in a `VITE_` variable or commit it to GitHub.

## API

- `GET /health`
- `GET /api/business`, `PUT /api/business`
- `GET /api/dashboard`
- `GET/POST/PUT/DELETE /api/products`
- `GET/POST/PUT/DELETE /api/customers`
- `GET/POST/PUT/DELETE /api/expenses`
- `GET/POST /api/sales`
- `POST /api/ai/chat`

Sales totals are calculated on the server from product prices. Stock validation and stock deduction occur in a MySQL transaction.

## Cloud Run deployment notes

Deploy backend and frontend as separate Cloud Run services. Use Cloud SQL for MySQL; a MySQL container on Cloud Run is not persistent production storage. Create the Cloud SQL instance and database, import `database/schema.sql`, configure the backend Cloud Run service with DB connection settings (or Cloud SQL connector/socket configuration), `CLIENT_URL`, and secret-managed `GEMINI_API_KEY`. Configure the frontend build argument `VITE_API_URL` to the deployed backend URL, then rebuild and deploy the frontend image.

The supplied backend Dockerfile listens on Cloud Run's `PORT` (default 8080). The frontend Nginx image listens on 8080. Configure backend CORS with the exact frontend URL.

Typical build commands (after configuring Artifact Registry and gcloud):

```bash
gcloud builds submit ./server --tag REGION-docker.pkg.dev/PROJECT/REPOSITORY/shopsaathi-api
gcloud builds submit ./client --tag REGION-docker.pkg.dev/PROJECT/REPOSITORY/shopsaathi-web --build-arg VITE_API_URL=https://YOUR_BACKEND_URL
```

Then deploy each image with `gcloud run deploy`. Use Secret Manager for API keys and database passwords. Cloud SQL connectivity and IAM must be configured for your chosen Cloud Run service account. Follow the current Google Cloud documentation for the exact Cloud SQL connection setup.

## Before competition submission

- Verify the latest competition rules and deployment requirements.
- Test all CRUD flows and stock deduction.
- Verify that no `.env`, API keys, passwords, or local database files are committed.
- Add authentication and authorization if required for production or multi-business use.
- Use a persistent managed MySQL database in production.
- Capture genuine screenshots from the deployed application.
- Do not claim unfinished features as complete.
