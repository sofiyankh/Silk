# SILK — Artistic Streetwear Label

Official e-commerce storefront and admin platform for **SILK**, a Tunisian streetwear label featuring heavyweight 450GSM cotton hoodies with botanical illustrations.

## Tech Stack
- **Framework:** Next.js 14 (App Router, ISR)
- **Database & ORM:** PostgreSQL (Supabase) with Prisma ORM
- **Styling & Motion:** Tailwind CSS, GSAP, Lenis
- **Deployment:** Netlify

## Local Setup
1. Copy `.env.example` to `.env` and fill in your database, Supabase, and admin credentials.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate Prisma client and start the development server:
   ```bash
   npx prisma generate
   npm run dev
   ```

## Deployment

- `DATABASE_URL` on Netlify/Supabase should use the pooler (port 6543) with `?pgbouncer=true&connection_limit=1`.
- `DIRECT_URL` (port 5432) is only for migrations.

## Author
- GitHub: [@sofiyankh](https://github.com/sofiyankh)
- Portfolio: [sofiyankh.github.io/SofieneKh](https://sofiyankh.github.io/SofieneKh/)
