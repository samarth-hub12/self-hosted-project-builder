# Local Loop

A self-hosted marketplace for discovering neighbourhood shops, browsing local products, and sending enquiries directly to sellers.

## Requirements

- Node.js 22 or newer
- npm

## Run locally

```sh
npm install
npm run dev
```

The development command creates the local SQLite database and starter categories when needed.

## Run on your server

```sh
npm install
npm run db:setup
```

Set `LOCAL_LOOP_ADMIN_EMAIL` and `LOCAL_LOOP_ADMIN_PASSWORD` in the server environment. Use a unique password with at least 12 characters, then create the first administrator:

```sh
npm run admin:create
npm run build
npm start
```

`npm start`, `npm run preview`, and `npm run admin:create` also prepare the database and starter categories before running. The setup is safe to repeat; `npm run db:setup` remains available when you want to prepare the database separately.

The database and uploaded product photos are stored under `~/.local/share/local-loop/` by default. Set `LOCAL_LOOP_DB_PATH` and `LOCAL_LOOP_UPLOAD_DIR` to choose other persistent locations, and back up both locations regularly.

## Hosting requirement

Local Loop uses native SQLite and your server's local filesystem. It requires a real Node.js server; the Lovable-hosted preview cannot run this backend. No managed database or paid API is configured. Use the self-hosted setup above to run the marketplace with persistent shared data.

## Marketplace behaviour

- Customers can browse without an account and send enquiries to sellers.
- Sellers can manage their storefront, products, availability, and enquiries.
- New seller storefronts stay private until an administrator approves them.
- The app uses local SQLite and server-side file storage; it does not require a managed database or paid API. WhatsApp links open only when a visitor chooses to contact a shop that way.
- Payments, delivery booking, and email-based password recovery are not included.
