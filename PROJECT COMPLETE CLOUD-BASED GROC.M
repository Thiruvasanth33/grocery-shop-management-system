# PROJECT: COMPLETE CLOUD-BASED GROCERY SHOP MANAGEMENT SYSTEM

## MAIN INSTRUCTION

Build a complete, production-oriented, responsive Grocery Shop Management System with multi-tenant accounts, role-based permissions, a FREE cloud database, real-time synchronization, product and category management, favourites, smart search, voice search, POS billing, printable invoices and billing history.

**IMPORTANT REQUIREMENTS:**

1. Use Supabase Free Plan as the database and authentication provider.
2. Product images are NOT required. Do not implement product image uploads, image URLs or image storage.
3. Do not use paid APIs, paid AI services or paid third-party services.
4. All features must work with real database records.
5. Do not create only a frontend demonstration.
6. Implement all actual functionality.
7. Do not leave unfinished buttons, dummy pages or placeholder operations.
8. Automatically prepare the complete database SQL scripts and explain how to execute them in Supabase.
9. Do not claim that database setup is complete until it has actually been executed and verified.

---

# 1. TECHNOLOGY STACK

Use:

- Frontend: React.js.
- Language: TypeScript.
- Styling: Tailwind CSS.
- Icons: Lucide React.
- Backend: Supabase.
- Database: Supabase PostgreSQL.
- Authentication: Supabase Auth.
- Authorization: PostgreSQL Row Level Security (RLS).
- Real-time synchronization: Supabase Realtime.
- Voice search: Browser Web Speech API.
- Printing: Browser print functionality.
- Data export: CSV and Excel-compatible formats.

Use free and open-source libraries.

# 2. SUPABASE PROJECT CONFIGURATION

Use my existing Supabase project.

The Supabase project must be connected to the application using:

- Supabase Project URL.
- Supabase Publishable Key.

Read these values from environment variables.

Create a `.env.example` file.

For a Vite application, use:

`VITE_SUPABASE_URL`

`VITE_SUPABASE_PUBLISHABLE_KEY`

Never expose the Supabase secret key or service_role key in frontend code.

## Supabase Dashboard Settings

My intended Supabase configuration is:

1. Enable Data API: ON.
2. Grant API access to new tables automatically: OFF.
3. Enable RLS on new tables automatically: ON.

Design the database and API permissions to work with these settings.

Do not depend on automatic API grants.

Generate the required SQL GRANT statements only where necessary and apply the minimum required permissions.

All sensitive tables must have appropriate RLS policies.

Do not disable RLS to make the application work.

---

# 3. AUTOMATIC DATABASE SQL GENERATION AND SETUP

THIS IS A VERY IMPORTANT REQUIREMENT.

I do not want to manually design the database or write SQL queries myself.

Antigravity must generate the complete Supabase PostgreSQL database structure.

Create a dedicated folder:

`supabase/migrations/`

Generate properly organized SQL migration files.

The migration files must contain all required database setup instructions.

## 3.1 Create all database tables

Create the following tables:

1. shops
2. profiles
3. shop_members
4. categories
5. products
6. product_variants, if required by the schema
7. favourites
8. bills
9. bill_items
10. shop_settings

Include all necessary:

- UUID primary keys.
- Foreign keys.
- Relationships.
- NOT NULL constraints.
- UNIQUE constraints.
- CHECK constraints.
- Default values.
- Created timestamps.
- Updated timestamps.
- Database indexes.

Every shop-owned record must contain a valid shop_id.

Ensure that products, categories, favourites, bills and bill items are associated with the correct shop.

Design the schema carefully to prevent duplicate records and incorrect relationships.

## 3.2 Generate complete SQL migration files

Create separate SQL files wherever appropriate.

For example:

`supabase/migrations/001_create_tables.sql`

`supabase/migrations/002_create_indexes.sql`

`supabase/migrations/003_create_functions_triggers.sql`

`supabase/migrations/004_enable_rls.sql`

`supabase/migrations/005_create_rls_policies.sql`

`supabase/migrations/006_configure_realtime.sql`

`supabase/migrations/007_billing_functions.sql`

The actual migration sequence must follow database dependencies.

All SQL files must contain valid PostgreSQL syntax.

Do not provide incomplete SQL examples.

Generate executable SQL that can be pasted into the Supabase SQL Editor.

## 3.3 Generate database functions and triggers

Create necessary PostgreSQL functions and triggers for:

- Automatically updating updated_at.
- Creating user profiles when appropriate after registration.
- Generating unique bill numbers.
- Validating shop membership.
- Checking owner and worker permissions.
- Processing billing transactions.
- Updating stock quantities safely.
- Preventing unauthorized price changes.
- Maintaining database consistency.

Use secure function permissions.

Any SECURITY DEFINER function must use a fixed safe search_path, perform explicit authorization checks and expose only the minimum required functionality.

Do not trust user-supplied shop IDs or role values.

## 3.4 Configure Row Level Security

Enable RLS on every sensitive table.

Generate complete RLS policies.

Policies must verify:

- Authenticated user identity.
- Shop membership.
- Owner permissions.
- Worker permissions.
- Record ownership and shop association.

Owners must have authorized access to their shop's information.

Workers must only have the permissions assigned to them.

Workers must never be able to modify selling prices or purchase prices through direct database requests.

Different shops must never access one another's records.

Test policies for SELECT, INSERT, UPDATE and DELETE operations.

Do not create overly permissive policies such as unrestricted access for authenticated users.

## 3.5 Configure Supabase Realtime

Enable Realtime for the necessary tables.

Configure synchronization for:

- Products.
- Product variants.
- Categories.
- Favourites.
- Bills.
- Bill items.
- Shop settings.

Make sure the application receives database changes and refreshes the relevant interface.

Respect RLS when accessing real-time data.

## 3.6 Database setup instructions

Create a file:

`SUPABASE_SETUP.md`

It must explain:

1. How to open the Supabase project.
2. How to open SQL Editor.
3. Which SQL migration to execute first.
4. How to execute the remaining SQL files.
5. How to verify table creation.
6. How to verify RLS is enabled.
7. How to verify database policies.
8. How to enable and verify Realtime.
9. How to connect the frontend.
10. How to test database connectivity.

If Antigravity has an authorized Supabase database connection or MCP integration, it may use that connection to apply migrations.

Otherwise, generate the complete SQL files and guide me through executing them manually.

Never pretend that SQL has been executed when it has only been generated.

## 3.7 Database verification

After database setup, verify:

- All tables exist.
- Foreign keys work.
- RLS is enabled.
- Policies are correctly configured.
- Database functions work.
- Triggers work.
- Realtime is enabled where required.
- Owner access works.
- Worker restrictions work.
- Shop isolation works.

Provide the SQL verification queries.

If any SQL produces an error, diagnose it and generate corrected SQL migrations.

Do not silently ignore database errors.

## 3.8 Database backup

I am using the Supabase Free Plan.

Do not assume automatic database backups are included.

Document how to:

- Export database data using Supabase CLI.
- Store backup copies separately.
- Export important billing records.
- Restore a database backup.
- Verify restored records.

Provide a practical manual backup procedure.

---

# 4. AUTHENTICATION AND MULTI-SHOP ACCOUNT SYSTEM

Implement:

- Registration.
- Login.
- Logout.
- Forgot password.
- Password reset.
- Account management.
- Protected routes.

Each shop must have its own unique Shop ID.

Multiple independent shop owners must be able to register.

Example:

Shop A:
- Own products.
- Own categories.
- Own prices.
- Own workers.
- Own favourites.
- Own billing history.

Shop B:
- Completely separate information.

Data must synchronize across mobile phones, tablets and computers.

Use Supabase Authentication and RLS.

Never trust the shop_id supplied by the frontend without verifying membership.

# 5. USER ROLES AND PERMISSIONS

## Owner

Owners can:

- Add, edit and delete products.
- Change selling prices.
- View purchase prices.
- Manage categories.
- Manage stock.
- Create bills.
- View billing history.
- View reports.
- Manage workers.
- Invite additional authorized owners.
- Manage shop settings.
- Export data.

## Worker

Workers can:

- View products.
- View selling prices.
- Search products.
- Add products to bills.
- Change quantities.
- Generate bills.
- Print receipts.
- View permitted billing history.

Workers cannot:

- Change selling prices.
- Edit purchase prices.
- Delete products.
- Manage shop settings.
- Manage users.
- Change permissions.

Enforce permissions through database policies and backend authorization.

Use a secure owner-controlled worker invitation process. Never expose Supabase administrative credentials to the frontend.

# 6. MAIN NAVIGATION

Create seven pages:

1. Home.
2. Products.
3. Categories.
4. Favourites.
5. Bills.
6. Search.
7. Settings.

Use a professional desktop sidebar and responsive mobile navigation.

# 7. HOME DASHBOARD

Display:

- Total products.
- Total categories.
- Today's bills.
- Today's sales.
- Total sales.
- Favourite products.
- Recent bills.
- Recently added products.
- Low-stock alerts.
- Quick actions.

Calculate everything from actual shop database records.

# 8. PRODUCT MANAGEMENT

Product images are not required.

Each product should support:

- Product ID.
- Product name.
- Category.
- Subcategory.
- Brand.
- Variant or size.
- Unit.
- Selling price.
- Purchase price (owner only).
- Barcode/SKU.
- Stock quantity.
- Low-stock threshold.
- Description.
- Created timestamp.
- Updated timestamp.

Owners can add, edit, delete, duplicate and update products.

Support multiple variants.

Examples:

Rice:
- Basmati Rice – India Gate – 1 kg.
- Basmati Rice – India Gate – 2 kg.
- Basmati Rice – India Gate – 5 kg.
- Ponni Rice – Different brands.

Oil:
- Coconut Oil – Parachute – 100 ml.
- Coconut Oil – Parachute – 200 ml.
- Coconut Oil – Parachute – 500 ml.
- Coconut Oil – MSR.
- Refined Oil – Separate subcategory.

Each variant must have its own selling price and stock.

Support kg, g, litre, ml, packet, piece, box and bottle.

Prevent accidental duplicates.

Allow adding new products at any time.

Support CSV import and export.

# 9. CATEGORY MANAGEMENT

Create categories and subcategories.

Examples:

- Rice.
- Oil.
- Flour.
- Pulses.
- Spices.
- Soaps.
- Detergents.
- Snacks.
- Beverages.
- Household Items.

Allow owners to add, rename, edit and delete categories.

Allow adding new categories at any time.

Prevent deletion of categories containing products unless reassigned.

# 10. FAVOURITES

Allow users to:

- Add products to favourites.
- Remove favourites.
- View frequently used products.
- Access favourites quickly during billing.

Store favourites separately for each shop and optionally each user.

# 11. BILLING AND POS SYSTEM

Create a professional POS interface.

Implement:

- Product search.
- Variant selection.
- Quantity entry.
- Add to cart.
- Increase/decrease quantity.
- Remove items.
- Automatic subtotal calculation.
- Discounts.
- Optional tax.
- Grand total.

Support:

- Cash.
- UPI.
- Other payment methods.

Generate unique bill numbers.

Before completing a bill, request confirmation.

After confirmation:

1. Save the bill.
2. Save bill items.
3. Preserve historical selling prices.
4. Update stock if enabled.
5. Record payment method.
6. Update dashboard information.

Use a secure database transaction or RPC function to process billing and stock changes atomically.

Prevent duplicate bill submissions.

Workers cannot modify prices through the frontend or database API.

# 12. BILL PRINTING

Support:

- A4.
- 58 mm thermal.
- 80 mm thermal.
- Browser PDF printing.

Display shop information, bill number, date, time, product details, quantities, prices, discount, tax and grand total.

Provide print and reprint functionality.

# 13. SMART SEARCH AND VOICE SEARCH

Search:

- Product name.
- Brand.
- Category.
- Subcategory.
- Variant.
- Size.
- Barcode.
- SKU.
- Price.

Provide category, brand, size and price filters.

Use browser Web Speech API for voice search.

Support English and Tamil wherever the browser supports them.

Do not use paid voice recognition services.

# 14. SETTINGS

Include:

- Shop profile.
- Shop name.
- Address.
- Phone.
- Currency.
- Tax settings.
- Receipt settings.
- Language selection.
- Account management.
- Worker management.
- Permissions.
- Password change.
- CSV export.
- Logout.

Default currency: Indian Rupee (₹).

Support English and Tamil.

Do not implement product image or shop logo uploads.

# 15. FREE CLOUD DATABASE

Use Supabase Free Plan.

Do not require a paid subscription.

Use PostgreSQL with:

- Authentication.
- RLS.
- Realtime.
- Foreign keys.
- Indexes.
- Secure functions.
- Database constraints.

Do not use localStorage as the primary database.

Do not expose secret credentials.

Explain free-plan limitations in the README.

If quotas are reached, display meaningful errors rather than silently losing data.

# 16. SECURITY AND DATA PROTECTION

Implement:

- Protected routes.
- Backend authorization.
- RLS policies.
- Shop isolation.
- Input validation.
- Secure environment variables.
- Error handling.
- Historical bill preservation.

Never expose service_role keys in frontend code.

Completed bills must remain available even if products are deleted.

Prevent workers from modifying prices or accessing purchase prices.

# 17. DESIGN AND USER EXPERIENCE

Create a modern, professional grocery POS dashboard.

Use:

- Clean light theme.
- Readable typography.
- Clear icons.
- Product cards without images.
- Responsive tables.
- Search bars.
- Filters.
- Loading indicators.
- Empty states.
- Confirmation dialogs.
- Success and error messages.

Support Android, tablets, laptops and desktops.

Prioritize speed and easy billing.

# 18. IMPLEMENTATION PROCESS

Follow this order:

PHASE 1: Inspect project and establish frontend structure.

PHASE 2: Configure Supabase connection and environment variables.

PHASE 3: Generate complete SQL migrations and database schema.

PHASE 4: Configure tables, indexes, functions, triggers, RLS and Realtime.

PHASE 5: Implement authentication and multi-shop architecture.

PHASE 6: Implement owner and worker permissions.

PHASE 7: Implement products and categories.

PHASE 8: Implement favourites, search and voice search.

PHASE 9: Implement dashboard.

PHASE 10: Implement POS billing and stock management.

PHASE 11: Implement printing and billing history.

PHASE 12: Implement settings and CSV import/export.

PHASE 13: Test the complete application.

Do not skip phases.

# 19. MANDATORY TESTING

Test:

1. New owner registration.
2. Shop creation.
3. Product creation.
4. Category creation.
5. Worker creation and login.
6. Worker price restrictions.
7. Bill generation.
8. Bill printing.
9. Owner billing history.
10. Two-device synchronization.
11. Multiple independent shops.
12. Shop data isolation.
13. Product price synchronization.
14. Historical price preservation.
15. Voice search.
16. CSV import/export.
17. Responsive layouts.
18. RLS security.
19. Database function authorization.
20. Database backup and restoration procedure.

Fix discovered errors before declaring completion.

# 20. FINAL DELIVERY

Provide:

1. Complete working application.
2. Frontend and backend integration.
3. Supabase database schema.
4. Complete SQL migration files.
5. RLS policies.
6. Database functions and triggers.
7. Realtime configuration.
8. SUPABASE_SETUP.md.
9. Environment variable example.
10. Installation instructions.
11. Deployment instructions.
12. Backup and restoration instructions.
13. README.
14. Testing results.
15. Remaining limitations, if any.

Do not claim that a feature works unless it has actually been implemented and tested.

If manual Supabase configuration is required, explain exactly what I must click and where I must paste the SQL.

If you have an authorized connection to Supabase, use it to apply and verify the database migrations. Otherwise, generate the SQL files and guide me through executing them manually.

Do not stop at a plan, design preview or frontend-only application.

---

# FINAL OBJECTIVE

Deliver a complete, secure, cloud-based Grocery Shop Management System supporting multiple independent shops, multiple owners and workers, free-tier cloud synchronization, product variants, individual pricing, favourites, search, Tamil and English voice search, billing and professional receipt printing.

**Highest priorities:**

1. Free cloud database.
2. Automatic SQL generation.
3. Easy Supabase database setup.
4. Secure multi-shop accounts.
5. Owner and worker permissions.
6. Accurate product prices.
7. Fast billing.
8. Real-time synchronization.
9. Professional printing.
10. No product images.
11. No paid third-party services.
12. Complete working application.