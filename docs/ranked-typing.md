# Ranked typing database

From the repository root, start Docker and run the same local database checks
as CI.

```sh
npm exec --yes --package=supabase@3.6.0 -- supabase db start
npm exec --yes --package=supabase@3.6.0 -- supabase test db
```

The first command starts the local database and applies the versioned migrations.
The test fixtures insert sample passages and timing rules inside a transaction
that rolls back. The checks cover private role grants, the start pause,
idempotent retries, per-session isolation, and expiration totals.

The migration leaves ranked starts paused without an active rule version. The
public typing test still uses local practice mode. Ranked endpoints, scoring,
leaderboard claims, Realtime, scheduled expiration, and production setup follow
the [backend plan](../agents/engineering/game-backend.md).
