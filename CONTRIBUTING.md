# Contributing to FreshLedger

1. Create a feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Keep database migrations in `supabase/migrations/` synchronized with any schema or RPC changes.
3. Never commit `.env` or secret credentials.
4. Run all verification checks before opening a pull request:
   ```bash
   npm run build
   npm run lint
   npm test
   ```
