# Каршеринг — повний стек (мобільний застосунок + REST API + MySQL)

Робоча реалізація системи каршерингу за матеріалами курсової роботи
«Розробка бази даних для сервісу каршерингу». Три сервіси у Docker,
піднімаються однією командою. Усі запити йдуть до реальної бази, яка
ініціалізується SQL-скриптами курсової. Покриває **повний Розділ 5**:
5.1 (5 екранів клієнта), 5.2 (5 екранів адміна), 5.3 (виклик усіх 6
збережених процедур), 5.4 (7 тригерів спрацьовують автоматично).

## Що покрито

| Розділ | Що реалізовано | Файли |
|--------|----------------|-------|
| **2** Схема БД (13 таблиць) | оригінальні скрипти | `db/init/01_create_tables.sql` |
| **2** Тестові дані + 2 `under_review` клієнти | для демо процедури `verify_client_documents` | `db/init/02_insert_data.sql`, `db/init/03_extra_data.sql` |
| **5.1.1** Карта (геозапит `ST_Distance_Sphere`) | пошук авто + ORDER BY distance_m | `MapScreen.jsx` |
| **5.1.2** Картка авто (JOIN 6 таблиць) + INSERT reservations | окрема кнопка «Забронювати 15 хв» | `CarCardScreen.jsx` |
| **5.1.3** Бронь активна + старт через `register_new_trip` | окремий екран із зворотним таймером | `ReservationScreen.jsx` |
| **5.1.3** Активна поїздка + `calculate_trip_cost` | секундний таймер, формула LEAST | `ActiveTripScreen.jsx` |
| **5.1.4** Історія (JOIN parking_zones + LIMIT/OFFSET) | пошук по даті/моделі | `TripsHistoryScreen.jsx` |
| **5.1.5** Профіль (3 запити: агрегати + штрафи + платежі) | + вкладка Оплата | `ProfileScreen.jsx`, `PaymentScreen.jsx` |
| **5.2** Дашборд (4 KPI + чарт `HOUR(start_time)` + pie) | за макетом ui_screen_06 | `AdminDashboardScreen.jsx` |
| **5.2** Автопарк + кнопка «На ТО» (`schedule_maintenance`) | за макетом ui_screen_07 | `AdminCarsScreen.jsx` |
| **5.2** Тарифи (категорії GROUP BY) | за макетом ui_screen_08 | `AdminTariffsScreen.jsx` |
| **5.2** Клієнти + черга `under_review` + штрафи | за макетом ui_screen_09 | `AdminClientsScreen.jsx` |
| **5.2** Звіти + кнопка «Згенерувати» (`monthly_revenue_report`) | за макетом ui_screen_10 | `AdminReportsScreen.jsx` |
| **5.3** Усі 6 процедур викликаються через REST | див. таблицю нижче | `api/main.py` |
| **5.4** Усі 7 тригерів спрацьовують | автоматично при INSERT/UPDATE | `db/init/04_procedures_triggers.sql` |

## Стек

| Сервіс | Технологія | Порт хосту |
|--------|------------|------------|
| `mysql` | MySQL 8.4 + init-скрипти курсової | 3308 |
| `api` | FastAPI + PyMySQL (Python 3.12) | 8000 |
| `web` | React 18 + Vite + Tailwind, віддається через nginx | 8080 |

Користувач — `client_id=1` (Іваненко Іван Володимирович, status=`active`).
Реальної авторизації нема — поза курсовою.

## Запуск

```bash
cd /home/saniksin/education/kursova/mobile_app
docker compose up -d --build
```

- **Веб (клієнт + адмін)**: http://localhost:8080/
- **REST API (Swagger)**: http://localhost:8000/docs
- **MySQL CLI**: `mysql -h 127.0.0.1 -P 3308 -uroot -prootpass carsharing`

Зупинка:
```bash
docker compose down       # зберігає БД у volume
docker compose down -v    # повне очищення (init-скрипти запустяться знову)
```

## Маршрути

### 5.1 Мобільний застосунок клієнта

Доступ через 4 нижні вкладки + ☰ (drawer-меню).

| Маршрут | Екран | Курсова | Що відбувається |
|---------|-------|---------|------------------|
| `/map` | Карта | 5.1.1 | `GET /api/cars` із фільтром по `body_type`, ST_Distance_Sphere |
| `/car/:id` | Картка авто | 5.1.2 | `GET /api/cars/:id` (JOIN 6 таблиць); кнопка → `POST /api/reservations` |
| `/reservation/active` | Бронь активна | 5.1.2→5.1.3 | таймер 15 хв; кнопка «Стартувати» → `POST /api/trips` (CALL `register_new_trip`) |
| `/trip/active` | Активна поїздка | 5.1.3 | секундний таймер; кнопка «Завершити» → `PATCH /api/trips/:id` (CALL `calculate_trip_cost`) |
| `/trips` | Історія | 5.1.4 | `GET /api/trips`, JOIN `parking_zones` (стартова + кінцева) |
| `/profile` | Профіль | 5.1.5 | `GET /api/me` (агрегати) + `/me/fines` + `/payments` |
| `/payment` | Оплата (вкладка) | 5.1.5 | `GET /api/payments` + `/payment-methods` |

### 5.2 Адмін-консоль оператора

| Маршрут | Екран | Макет | Що відбувається |
|---------|-------|-------|------------------|
| `/admin/dashboard` | Дашборд | ui_screen_06 | 4 KPI + 24-годинний bar + pie 5 статусів |
| `/admin/cars` | Автопарк | ui_screen_07 | таблиця 12 авто + фільтр `?status` + кнопка «На ТО» |
| `/admin/tariffs` | Тарифи та категорії | ui_screen_08 | 2-колоночний layout: 3 категорії × 2 тарифи |
| `/admin/clients` | Клієнти та інциденти | ui_screen_09 | секція `under_review` + 4 фільтри + кнопка «Видати штраф» |
| `/admin/reports` | Звіти та експорт | ui_screen_10 | місячна виручка + утилізація + ТОП-10 + згенерувати по моделям |

## REST API

Усі ендпоінти відповідають REST: іменники в URL, методи виражають дію,
коди 200/201/204/404/409/422.

```
# 5.1.1 Карта
GET    /api/cars[?body=...&status=...&lat=&lng=&radius_m=]   ST_Distance_Sphere

# 5.1.2 Картка авто + бронювання
GET    /api/cars/{id}                                         JOIN tariff_categories
POST   /api/reservations                       → 201 + Loc    тригер trg_validate_reservation
GET    /api/reservations[?status=active]                     список активних броней клієнта

# 5.1.3 Поїздки
POST   /api/trips                              → 201 + Loc    CALL register_new_trip
GET    /api/trips/{id}                                        повна картка з тарифом
GET    /api/trips[?status=in_progress&q=&limit=&offset=]     LIMIT/OFFSET пагінація
PATCH  /api/trips/{id}  body {"status":"completed"}          CALL calculate_trip_cost + UPDATE
PATCH  /api/trips/{id}  body {"status":"cancelled"}          скасування

# 5.1.5 Профіль і платежі
GET    /api/me                              агрегати + initials
GET    /api/me/fines                        JOIN trips→fines
GET    /api/payments                        останні 20
GET    /api/payment-methods                 хардкод (БД не має таблиці карток)

# 5.2 Адмін-консоль
GET    /api/admin/dashboard                 revenue_today + status + live_trips
GET    /api/admin/dashboard/hourly          GROUP BY HOUR(start_time) за 30 днів
GET    /api/admin/cars[?status=&brand_id=&zone_id=]
GET    /api/admin/tariffs                   GROUP BY tariff + cars_assigned
GET    /api/admin/clients                   реєстр + total_spent + unpaid_fines
GET    /api/admin/clients/under-review      черга модерації
GET    /api/admin/analytics                 місячна виручка + утилізація + ТОП-10

# 5.3 Виклик збережених процедур через REST
POST   /api/admin/cars/{id}/maintenance     → 201      CALL schedule_maintenance
POST   /api/admin/trips/{id}/fines          → 201      CALL process_fine
POST   /api/admin/clients/{id}/verify       → 200      CALL verify_client_documents
GET    /api/admin/reports/monthly?year=&month=         CALL monthly_revenue_report
```

Кожен ендпоінт у `api/main.py` має docstring із посиланням на пункт
курсової, який реалізує.

## Розділ 5.3 — мапа збережених процедур

| Процедура | Де викликається | Сценарій |
|-----------|-----------------|----------|
| `register_new_trip` | `POST /api/trips` | Конвертує бронь у поїздку, оновлює авто, закриває reservation |
| `calculate_trip_cost` | `PATCH /api/trips/{id}` | LEAST(per_min, per_hour, per_day) — фіксує `duration_min` у trips* |
| `process_fine` | `POST /api/admin/trips/{id}/fines` | Видає штраф; якщо у клієнта ≥3 unpaid → блокування |
| `schedule_maintenance` | `POST /api/admin/cars/{id}/maintenance` | Перевод авто на ТО з валідацією статусу |
| `verify_client_documents` | `POST /api/admin/clients/{id}/verify` | Затвердження/відхилення нового клієнта |
| `monthly_revenue_report` | `GET /api/admin/reports/monthly` | Звіт виручки в розрізі моделей за місяць |

> *Примітка про `calculate_trip_cost`: процедура з курсової працює з
> цілими хвилинами через `TIMESTAMPDIFF(MINUTE, ...)`, тож при тривалості
> 30-59 секунд видає 1 хв = 1×price_per_min. Мобільний застосунок під час
> поїздки показує **секундну точність** ((sec/60)×price_per_min) і ту ж
> вартість записує у `trips.total_cost` — скільки нараховує клієнт,
> стільки й знімається при завершенні. Виклик `CALL calculate_trip_cost`
> зберігається для відповідності 5.3 і фіксує `duration_min`. У реальних
> каршерингах (Bolt Drive, BlaBlaCar) застосовується саме секундна
> тарифікація — це невелике академічне розширення процедури курсової
> заради адекватного UX.

## Розділ 5.4 — мапа тригерів

Усі 7 тригерів створені в `db/init/04_procedures_triggers.sql` і
спрацьовують автоматично:

| Тригер | Подія | Що робить |
|--------|-------|-----------|
| `trg_validate_reservation` | BEFORE INSERT reservations | Перевіряє active клієнта і available авто; перекладає авто у reserved |
| `trg_after_trip_complete` | AFTER UPDATE trips | При status=completed: авто → available, mileage += distance, оновлює зону |
| `trg_check_block_client` | AFTER INSERT fines | Якщо у клієнта ≥3 unpaid → блокує (status='blocked') |
| `trg_audit_payment` | AFTER INSERT payments | Записує у `payment_audit`; якщо fine paid — позначає штраф як paid |
| `trg_payment_link_check_insert` | BEFORE INSERT payments | Гарантує trip_id для type='trip', fine_id для type='fine' |
| `trg_payment_link_check_update` | BEFORE UPDATE payments | Аналогічна перевірка при UPDATE |
| `trg_after_license_insert` | AFTER INSERT driver_licenses | Якщо посвідчення не прострочене — клієнт переходить pending → under_review |

## Як перевірити що все це реально працює

Увімкнути general_log і подивитися SQL-трафік під час сценарію
бронювання → старту → завершення:

```bash
docker exec carsharing-mysql mysql -uroot -prootpass -e \
  "SET GLOBAL log_output='TABLE'; SET GLOBAL general_log='ON'; \
   TRUNCATE mysql.general_log;"

# у браузері: /map → /car/1 → "Забронювати 15 хв" → "Стартувати"
#             → таймер тікає → "Завершити поїздку"

docker exec carsharing-mysql mysql -uroot -prootpass carsharing -e \
  "SELECT event_time, LEFT(argument, 200) FROM mysql.general_log \
   WHERE command_type='Query' AND argument NOT LIKE '%general_log%' \
   ORDER BY event_time;"
```

У логах побачиш:
1. `INSERT INTO reservations` → внутрішній `UPDATE cars SET status='reserved' WHERE car_id=NEW.car_id` (тригер)
2. `CALL register_new_trip(...)` → внутрішні `INSERT trips`, `UPDATE cars`, `UPDATE reservations`
3. `UPDATE trips SET duration_min=...` + `CALL calculate_trip_cost`
4. `UPDATE trips SET status='completed', total_cost=...` → тригер `trg_after_trip_complete`
5. `INSERT INTO payments` → тригер `trg_audit_payment`

## Структура

```
mobile_app/
├── docker-compose.yml          3 сервіси: mysql, api, web
├── api/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── main.py                 23 ендпоінти у порядку 5.1.1 → 5.2 → 5.3
├── db/
│   ├── client.cnf              default-character-set=utf8mb4
│   └── init/
│       ├── 01_create_tables.sql        (з курсової)
│       ├── 02_insert_data.sql          (з курсової)
│       ├── 03_extra_data.sql           2 under_review клієнти для процедури verify
│       └── 04_procedures_triggers.sql  (з курсової)
├── web/
│   ├── Dockerfile              multi-stage: Node build → nginx serve
│   └── nginx.conf              / → SPA, /api/ → proxy http://api:8000
└── src/
    ├── api/client.js           fetch-обгортка з RESTful методами
    ├── components/
    │   ├── Header.jsx          верхній бар із гамбургером
    │   ├── BottomTabs.jsx      4 нижні вкладки клієнта
    │   └── MenuDrawer.jsx      бічне меню (4 user + 5 admin links)
    └── screens/                12 екранів
        ├── MapScreen.jsx                  5.1.1
        ├── CarCardScreen.jsx              5.1.2
        ├── ReservationScreen.jsx          5.1.2→5.1.3 (двокрокова бронь)
        ├── ActiveTripScreen.jsx           5.1.3
        ├── TripsHistoryScreen.jsx         5.1.4
        ├── ProfileScreen.jsx              5.1.5
        ├── PaymentScreen.jsx              5.1.5 (вкладка)
        ├── AdminDashboardScreen.jsx       5.2 ui_screen_06
        ├── AdminCarsScreen.jsx            5.2 ui_screen_07
        ├── AdminTariffsScreen.jsx         5.2 ui_screen_08
        ├── AdminClientsScreen.jsx         5.2 ui_screen_09
        └── AdminReportsScreen.jsx         5.2 ui_screen_10
```

## Розробка фронту окремо (без перебудови web-контейнера)

```bash
docker compose up -d mysql api      # тільки БД + API
npm install
npm run dev                          # http://localhost:5173 з proxy на :8000
```

## Збереження даних

База живе у Docker volume `mobile_app_carsharing-data`
(`/var/lib/docker/volumes/`). `docker compose down` дані лишаються;
`down -v` видаляє volume і init-скрипти курсової запустяться знову при
наступному `up`.
