# Auth testing (Emergent Google Auth)
- Create user in `users` (user_id, tenant_id, email, name, role) + `user_sessions` (user_id, session_token, expires_at Date).
- Pre-seeded: tokens test_session_owner / test_session_staff in tenant_docessonhos.
- Browser: add cookie session_token (httpOnly, secure, sameSite None, path /) for the REACT_APP_BACKEND_URL host, then open /dashboard.
- API: `Authorization: Bearer <token>`; GET /api/auth/me must return {user, tenant, plan}.
