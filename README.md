# Evenora Life Atlas

/skill:migrate-external-project Source: code archive. Migrate the attached project into Lovable.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://evenora-life-atlas.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/9aed501b-924b-4df2-b805-da9b095ba7da).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
## Database migrations

This project has Supabase-specific SQL migrations in `supabase/migrations/`. Apply pending migrations to the linked Supabase project before deploying source changes that depend on them. Do not place Supabase Storage or auth-dependent SQL migrations in the Drizzle migration journal.
