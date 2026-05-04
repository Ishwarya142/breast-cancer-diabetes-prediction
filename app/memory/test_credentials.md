# AI Clinical Copilot — Test Credentials

## Demo doctor account (already created)
- Email: `demo@clinic.com`
- Password: `demo123`
- Role: `doctor`
- Name: Dr. Demo

## Notes for testing agents
- Token-based JWT auth. Login via POST /api/auth/login returns `{ token, user }`.
- All authenticated endpoints expect `Authorization: Bearer <token>` header.
- New users can be registered via POST /api/auth/register. Passwords must be ≥6 chars.
- Frontend base URL is in /app/frontend/.env (REACT_APP_BACKEND_URL).
