# Deployment checklist

1. Push the source to the required public GitHub repository.
2. Create a Google Cloud project and enable Cloud Run, Artifact Registry, Cloud Build, and Cloud SQL Admin APIs.
3. Create a Cloud SQL for MySQL instance and database named `shopsaathi`.
4. Import `database/schema.sql` into Cloud SQL.
5. Create a Secret Manager secret for the database password and (optionally) Gemini API key.
6. Deploy the backend image. Configure `DB_HOST`/Cloud SQL socket connection, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `CLIENT_URL`, and secret references. Cloud SQL connectivity must be configured for the Cloud Run service.
7. Deploy frontend with build arg `VITE_API_URL` set to the backend service URL.
8. Update backend `CLIENT_URL` to the deployed frontend URL and redeploy backend.
9. Open the frontend URL and test dashboard, product CRUD, customer CRUD, expenses, sales, stock deduction and AI fallback/Gemini.
10. Keep database credentials and AI keys out of GitHub.

This is a single-business demo MVP. Implement and test authentication/authorization before using it as a multi-tenant production service.
