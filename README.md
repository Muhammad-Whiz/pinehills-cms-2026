<div align="center">

<img src="assets/banner.svg" alt="Pine Hills CMS 2026" width="100%" />

# Pine Hills CMS 2026

> Campus management system — students, staff, fees and academics

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js) ![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178c6?style=for-the-badge&logo=typescript&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=for-the-badge&logo=tailwindcss&logoColor=white) ![License](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge) ![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?style=for-the-badge&logo=vercel)

</div>

<div align="center">

### Live demo

**[Open the live site here](https://pinehills-cms-2026-pink.vercel.app)**

</div>

## About

A campus management system for the Pine Hills group: students, staff, classes, attendance, fees and academic records behind a role-gated dashboard.

## Features

- Student & staff records management
- Class, section and subject organization
- Attendance tracking
- Fee vouchers and payment status
- Role-gated admin dashboard
- Responsive modern UI

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 · TypeScript · Tailwind CSS · shadcn/ui |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS |
| Hosting | Vercel |

## Getting started

```bash
# clone
git clone https://github.com/Muhammad-Whiz/pinehills-cms-2026.git
cd pinehills-cms-2026

# install
npm install

# run the dev server
npm run dev

# production build
npm run build
```

## Environment

No real credentials are stored in this repository. If the app needs environment
variables, create a `.env` with your own values (see `prisma/schema.prisma`
for the expected `DATABASE_URL` shape).

## Project structure

```
pinehills-cms-2026/
├── src/            # application source (Next.js App Router)
├── public/         # static assets
├── assets/         # README banner
├── package.json
├── prisma/         # database schema
└── README.md
```

## License

Released under the [MIT License](LICENSE).

---

<div align="center">

Built by **[Muhammad Hammad](https://github.com/Muhammad-Whiz)** · Islamabad / Abbottabad, Pakistan

</div>
