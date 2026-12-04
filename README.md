# Campus Event & Ticketing Hub (`campus-event-hub`)

A full-stack **Next.js (App Router) + TypeScript** web application built for **CSE 3206 – Software Engineering Sessional (RUET)**. It models campus event management, role-gated publishing, dynamic ticket pricing, seat-safe booking, pluggable notifications, and real-time analytics using a modular OOP domain architecture.

---

## How the Project Works (End-to-End Architecture)

The codebase separates presentation, HTTP routing, domain business logic, and persistence into four distinct layers:

```text
React UI (src/components/EventHubClient.tsx)
   │  fetch() JSON requests
   ▼
Thin Next.js API Routes (src/app/api/*/route.ts)
   │  createServiceContainer() + handleApiError()
   ▼
Pure OOP Domain Services (src/modules/*)
   │  depends only on interfaces in src/domain/repositories.ts
   ▼
JsonStorageAdapter (src/infrastructure/JsonStorageAdapter.ts)
   │  queued atomic writes (temp file + rename)
   ▼
Persistent JSON Store (data/db.json)
```

1. **Client UI (`src/app/page.tsx` & `src/components/EventHubClient.tsx`)**: Renders the dashboard (analytics cards, event catalog, pricing/channel selectors, booking & notification logs, account registration, and organizer event creation forms). It contains zero business rules and communicates exclusively via REST endpoints.
2. **Thin REST API Routes (`src/app/api/`)**: Route handlers (`/api/auth`, `/api/events`, `/api/bookings`, `/api/analytics`) use `export const dynamic = "force-dynamic"`, wire services through `createServiceContainer()` (`src/infrastructure/container.ts`), and map `DomainError` subclasses (`ValidationError` `400`, `UnauthorizedError` `403`, `NotFoundError` `404`, `ConflictError` `409`) to HTTP responses via `handleApiError`.
3. **Domain Services (`src/modules/`)**: Pure TypeScript classes receiving repository interfaces via constructor injection, making them independent of Next.js and easy to unit test with `jest.fn()` mocks.
4. **JSON Persistence (`src/infrastructure/JsonStorageAdapter.ts`)**: Reads and mutates `data/db.json` (auto-seeding default RUET demo accounts and events if missing) using an in-process promise queue (`writeQueue`) and atomic temp-file replacement.

---

## Functional Modules

| Module                              | File                                               | Responsibilities                                                                                                                                                                                       |
| :---------------------------------- | :------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Auth & Role Management**       | `src/modules/auth/AuthService.ts`                  | Registers `STUDENT`, `ORGANIZER`, and `ADMIN` users, validates/normalizes emails, prevents duplicate emails, and enforces `assertCanManageEvents(userId)`.                                             |
| **2. Event Management**             | `src/modules/events/EventService.ts`               | Gates event creation to `ORGANIZER`/`ADMIN`, validates integer `totalSeats >= 1` and non-negative `basePriceBdt`, initializes `availableSeats = totalSeats`, and sorts events chronologically.         |
| **3. Ticket Booking & Seat Engine** | `src/modules/booking/BookingService.ts`            | Validates user & event existence, prevents duplicate `CONFIRMED` bookings per `(eventId, userId)`, checks `availableSeats > 0`, decrements seats, applies dynamic pricing, and triggers notifications. |
| **4. Notification Service**         | `src/modules/notifications/NotificationFactory.ts` | Dispatches and persists booking confirmations over `EMAIL` or `IN_APP` channels.                                                                                                                       |
| **5. Analytics & Reporting**        | `src/modules/analytics/AnalyticsService.ts`        | Aggregates `totalEvents`, `totalBookings`, `confirmedBookings`, `totalRevenueBdt`, `totalCapacity`, `totalBookedSeats`, and `occupancyRatePercent`.                                                    |

---

## Design Patterns Used

### 1. Strategy Pattern (Behavioral)

- **File:** `src/modules/booking/PricingStrategy.ts`
- **Participants:**
  - `PricingStrategy` interface (`tier`, `calculatePrice(basePriceBdt)`, `getDiscountLabel()`)
  - Concrete strategies: `RegularPricingStrategy` (100% rate), `StudentPricingStrategy` (50% off), `EarlyBirdPricingStrategy` (25% off)
  - Resolver: `PricingStrategyResolver.resolve(tier)`
- **How it works:** `BookingService.bookTicket()` resolves a `PricingStrategy` for the requested `PricingTier` and delegates price calculation to it instead of hardcoding `if/else` or `switch` discount math inside the booking workflow. New tiers can be added without modifying `BookingService`.

### 2. Factory Method Pattern (Creational)

- **File:** `src/modules/notifications/NotificationFactory.ts`
- **Participants:**
  - Product interface: `INotifier` (`channel`, `send(payload)`)
  - Base & concrete products: `BaseNotifier`, `EmailNotifier`, `InAppNotifier`
  - Creator: `NotificationFactory.createNotifier(channel, notificationRepo)`
- **How it works:** `BookingService` requests a notifier by `NotificationChannel` (`EMAIL` or `IN_APP`) without instantiating concrete delivery classes directly. Each notifier formats recipients appropriately (e.g., lowercase email vs. `in-app:<userId>`) and persists a `NotificationRecord` if a repository is provided.

### 3. Adapter Pattern (Structural)

- **File:** `src/infrastructure/JsonStorageAdapter.ts` (implementing `src/domain/repositories.ts`)
- **Participants:**
  - Target interfaces: `IUserRepository`, `IEventRepository`, `IBookingRepository`, `INotificationRepository`
  - Adaptee: Node.js `fs/promises` file I/O on `data/db.json`
  - Adapters: `JsonStorageAdapter` exposing `JsonUserRepositoryAdapter`, `JsonEventRepositoryAdapter`, `JsonBookingRepositoryAdapter`, and `JsonNotificationRepositoryAdapter`
- **How it works:** Adapts low-level JSON file reads and queued atomic writes to clean asynchronous repository interfaces. Because services depend only on repository interfaces, `JsonStorageAdapter` can be swapped for a PostgreSQL/Prisma adapter in `src/infrastructure/container.ts` without changing `src/modules/`.

---

## API Endpoints

| Method         | Route            | Purpose                                                                |
| :------------- | :--------------- | :--------------------------------------------------------------------- |
| `GET` / `POST` | `/api/auth`      | List users / register a new `STUDENT`, `ORGANIZER`, or `ADMIN` account |
| `GET` / `POST` | `/api/events`    | List upcoming events / create an organizer-gated event                 |
| `GET` / `POST` | `/api/bookings`  | List bookings & notifications (optional `?userId=`) / book a ticket    |
| `GET`          | `/api/analytics` | Fetch live `AnalyticsSummary` metrics                                  |

---

## Getting Started & Running Tests

### Install & Run Development Server

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Run Unit Tests & Coverage (Jest + ts-jest)

Unit tests in `tests/unit/BookingService.test.ts` and `tests/unit/AuthAndEvent.test.ts` use `jest.fn()` mocks to isolate domain services from disk I/O:

```bash
npm test
```

### Run End-to-End Browser Test (Selenium WebDriver)

Start the Next.js server in one terminal, then run Selenium in a second terminal:

```bash
# Terminal 1
npm run dev

# Terminal 2
npm run test:e2e
```

### Lint, Production Build & CI

```bash
npm run lint
npm run build
```

Automated CI is configured in `.github/workflows/ci.yml` to run `npm ci`, `npm test`, `npm run lint`, and `npm run build` on pushes to `main` and `feature/*` branches and on Pull Requests.

---

## Key Project Files

- `src/domain/` — `types.ts`, `repositories.ts`, `errors.ts`
- `src/modules/` — `auth/`, `events/`, `booking/`, `notifications/`, `analytics/`
- `src/infrastructure/` — `JsonStorageAdapter.ts`, `container.ts`
- `src/app/` — Next.js App Router pages and `/api/*` handlers
- `tests/unit/` — Jest unit test suites (`BookingService.test.ts`, `AuthAndEvent.test.ts`)
- `tests/e2e/booking.selenium.js` — Headless Chrome Selenium E2E script
- `docs/diagrams/` — Mermaid (`.mmd`) and rendered `.png` architecture/UML diagrams
- `.github/workflows/ci.yml` — GitHub Actions CI pipeline

##This is a demo text for testing
