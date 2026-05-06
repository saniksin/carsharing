"""
FastAPI для каршерингової БД (схема — Розділ 2 курсової, 13 таблиць).

Кожен ендпоінт реалізує конкретний SQL-запит або виклик процедури/тригера
з Розділу 5 курсової «Проєктування користувацького інтерфейсу, збережених
процедур і тригерів». Порядок ендпоінтів повторює порядок підпунктів
розділу: 5.1.1 → 5.1.2 → 5.1.3 → 5.1.4 → 5.1.5 → 5.2.

Користувач — захардкоджений CURRENT_CLIENT_ID із env (за замовчуванням 1 —
Іваненко Іван Володимирович, status='active').
"""
import os
from contextlib import contextmanager

import pymysql
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ============================================================
# Конфігурація з'єднання та допоміжне
# ============================================================
DB_CONFIG = dict(
    host=os.environ.get("DB_HOST", "localhost"),
    port=int(os.environ.get("DB_PORT", "3306")),
    user=os.environ.get("DB_USER", "root"),
    password=os.environ.get("DB_PASS", "rootpass"),
    database=os.environ.get("DB_NAME", "carsharing"),
    charset="utf8mb4",
    cursorclass=pymysql.cursors.DictCursor,
    autocommit=False,
)

CURRENT_CLIENT_ID = int(os.environ.get("CURRENT_CLIENT_ID", "1"))

# Дефолтна точка клієнта — центр Києва (Майдан Незалежності).
# Використовується у запиті 5.1.1, якщо застосунок не передав геолокацію.
DEFAULT_CLIENT_LAT = 50.4501
DEFAULT_CLIENT_LNG = 30.5234
DEFAULT_SEARCH_RADIUS_M = 5000

app = FastAPI(title="Carsharing API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@contextmanager
def db_cursor(commit: bool = False):
    conn = pymysql.connect(**DB_CONFIG)
    try:
        cur = conn.cursor()
        yield cur
        if commit:
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


BODY_TYPE_UA = {
    "sedan": "Седан", "hatchback": "Хетчбек", "crossover": "Кросовер",
    "suv": "SUV", "minivan": "Мінівен", "coupe": "Купе", "wagon": "Універсал",
}
STATUS_UA = {
    "available": "Доступне", "reserved": "Заброньоване",
    "in_trip": "У поїздці", "maintenance": "На обслуговуванні",
    "inactive": "Неактивне",
}


def serialize_car(row: dict) -> dict:
    return {
        "id": row["car_id"],
        "brand": row["brand_name"],
        "model": row["model_name"],
        "year": row["year"],
        "plate": row["license_plate"],
        "color": row["color"],
        "mileage": row["mileage"],
        "body": BODY_TYPE_UA.get(row.get("body_type"), row.get("body_type") or ""),
        "body_raw": row.get("body_type"),
        "fuel_type": row.get("fuel_type"),
        "seats": row.get("seats"),
        "status": row["status"],
        "status_ua": STATUS_UA.get(row["status"], row["status"]),
        "tariff": row.get("tariff_name"),
        "tariffCategory": row.get("tariff_category"),
        "pricePerMin": float(row["price_per_min"]) if row.get("price_per_min") is not None else None,
        "pricePerHour": float(row["price_per_hour"]) if row.get("price_per_hour") is not None else None,
        "pricePerDay": float(row["price_per_day"]) if row.get("price_per_day") is not None else None,
        "minMin": 15,
        "minPrice": round(float(row["price_per_min"]) * 15, 2) if row.get("price_per_min") else None,
        "zone": row.get("zone_name"),
        "zoneAddress": row.get("zone_address"),
    }


# ============================================================
# 5.1 Мобільний застосунок клієнта
# ============================================================

# ---------- 5.1.1 Карта (домашній екран) ----------
@app.get("/api/cars")
def list_cars(
    body: str | None = None,
    status: str = "available",
    lat: float | None = None,
    lng: float | None = None,
    radius_m: int | None = None,
):
    """
    Реалізує запит з п. 5.1.1 курсової: фільтр доступних авто
    у радіусі від клієнта з обчисленням геодезичної відстані
    (ST_Distance_Sphere) і сортуванням за зростанням distance_m.
    """
    client_lat = lat if lat is not None else DEFAULT_CLIENT_LAT
    client_lng = lng if lng is not None else DEFAULT_CLIENT_LNG
    search_radius = radius_m if radius_m is not None else DEFAULT_SEARCH_RADIUS_M

    sql = """
    SELECT  c.car_id, c.license_plate, c.year, c.color, c.mileage, c.status,
            cm.name      AS model_name,
            cm.body_type AS body_type,
            cm.fuel_type AS fuel_type,
            cm.seats     AS seats,
            b.name       AS brand_name,
            t.name       AS tariff_name,
            t.price_per_min, t.price_per_hour, t.price_per_day,
            pz.name      AS zone_name,
            pz.address   AS zone_address,
            pz.latitude  AS zone_lat,
            pz.longitude AS zone_lng,
            ST_Distance_Sphere(POINT(pz.longitude, pz.latitude),
                               POINT(%s, %s)) AS distance_m
    FROM    cars c
            JOIN car_models    cm ON cm.model_id = c.model_id
            JOIN brands        b  ON b.brand_id  = cm.brand_id
            JOIN tariffs       t  ON t.tariff_id = c.tariff_id
            JOIN parking_zones pz ON pz.zone_id  = c.current_zone_id
    WHERE   c.status = %s
      AND   ST_Distance_Sphere(POINT(pz.longitude, pz.latitude),
                               POINT(%s, %s)) <= pz.boundary_radius_m + %s
    """
    params: list = [client_lng, client_lat, status,
                    client_lng, client_lat, search_radius]

    if body and body.lower() != "усі":
        body_to_raw = {v.lower(): k for k, v in BODY_TYPE_UA.items()}
        raw = body_to_raw.get(body.lower())
        if raw:
            sql += " AND cm.body_type = %s"
            params.append(raw)

    sql += " ORDER BY distance_m ASC"

    with db_cursor() as cur:
        cur.execute(sql, params)
        rows = cur.fetchall()
    out = []
    for r in rows:
        car = serialize_car(r)
        car["distanceM"] = round(float(r["distance_m"]), 0) if r["distance_m"] is not None else None
        out.append(car)
    return out


# ---------- 5.1.2 Картка авто ----------
@app.get("/api/cars/{car_id}")
def get_car(car_id: int):
    """
    Реалізує запит з п. 5.1.2 курсової: повна картка авто одним JOIN-запитом
    з шести таблиць (cars, car_models, brands, tariffs, tariff_categories,
    parking_zones). Додатково повертає кількість і середню тривалість
    завершених поїздок цього авто (для рейтингу).
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT  c.car_id, c.license_plate, c.color, c.year, c.mileage, c.status,
                    b.name AS brand_name, cm.name AS model_name,
                    cm.body_type, cm.fuel_type, cm.seats,
                    tc.name AS tariff_category,
                    t.name  AS tariff_name,
                    t.price_per_min, t.price_per_hour, t.price_per_day,
                    pz.name    AS zone_name,
                    pz.address AS zone_address
            FROM    cars c
            JOIN    car_models        cm  ON cm.model_id    = c.model_id
            JOIN    brands            b   ON b.brand_id     = cm.brand_id
            JOIN    tariffs           t   ON t.tariff_id    = c.tariff_id
            JOIN    tariff_categories tc  ON tc.category_id = t.category_id
            LEFT JOIN parking_zones   pz  ON pz.zone_id     = c.current_zone_id
            WHERE   c.car_id = %s
            """,
            (car_id,),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, f"car {car_id} not found")

        cur.execute(
            """
            SELECT COUNT(*) AS total_trips,
                   COALESCE(AVG(duration_min), 0) AS avg_duration
              FROM trips WHERE car_id = %s AND status = 'completed'
            """,
            (car_id,),
        )
        stats = cur.fetchone()
    car = serialize_car(row)
    car["totalTrips"] = int(stats["total_trips"])
    car["avgDuration"] = round(float(stats["avg_duration"]), 1)
    return car


# ---------- 5.1.2 Бронювання авто на 15 хвилин ----------
class ReserveCarRequest(BaseModel):
    car_id: int


@app.get("/api/reservations")
def list_reservations(status: str | None = None):
    """
    Реалізує допоміжний REST-ресурс п. 5.1.2 курсової: список бронювань
    поточного клієнта. Використовується мобільним застосунком, щоб
    відобразити стан 'у вас активна бронь, до старту N хв' до етапу 5.1.3.
    """
    where = "WHERE r.client_id = %s"
    params: list = [CURRENT_CLIENT_ID]
    if status:
        where += " AND r.status = %s"
        params.append(status)
    with db_cursor() as cur:
        cur.execute(
            f"""
            SELECT r.reservation_id, r.car_id, r.start_time, r.end_time, r.status,
                   c.license_plate, b.name AS brand_name, cm.name AS model_name,
                   z.name AS zone_name
              FROM reservations r
              JOIN cars c        ON c.car_id = r.car_id
              JOIN car_models cm ON cm.model_id = c.model_id
              JOIN brands b      ON b.brand_id = cm.brand_id
              LEFT JOIN parking_zones z ON z.zone_id = c.current_zone_id
              {where}
             ORDER BY r.reservation_id DESC
            """,
            params,
        )
        rows = cur.fetchall()
    return [
        {
            "reservation_id": r["reservation_id"],
            "car_id": r["car_id"],
            "carBrand": f"{r['brand_name']} {r['model_name']}",
            "plate": r["license_plate"],
            "zone": r["zone_name"],
            "startTime": r["start_time"].isoformat() if r["start_time"] else None,
            "endTime": r["end_time"].isoformat() if r["end_time"] else None,
            "endTimeTs": int(r["end_time"].timestamp() * 1000) if r["end_time"] else None,
            "status": r["status"],
        }
        for r in rows
    ]


@app.post("/api/reservations", status_code=201)
def create_reservation(req: ReserveCarRequest, response: Response):
    """
    Реалізує INSERT з п. 5.1.2 курсової: створює короткострокове
    бронювання на 15 хв (NOW() … DATE_ADD(NOW(), INTERVAL 15 MINUTE)).
    Перед вставкою спрацьовує тригер trg_validate_reservation (п. 5.4):
    перевіряє статус клієнта='active', доступність авто='available'
    і автоматично переводить cars.status у 'reserved'.

    REST: POST /api/reservations → 201 Created з Location-заголовком.
    """
    with db_cursor(commit=True) as cur:
        try:
            cur.execute(
                """
                INSERT INTO reservations (client_id, car_id, start_time, end_time, status)
                VALUES (%s, %s, NOW(), DATE_ADD(NOW(), INTERVAL 15 MINUTE), 'active')
                """,
                (CURRENT_CLIENT_ID, req.car_id),
            )
            reservation_id = cur.lastrowid
        except pymysql.err.OperationalError as e:
            raise HTTPException(409, str(e.args[1] if len(e.args) > 1 else e))
    response.headers["Location"] = f"/api/reservations/{reservation_id}"
    return {"reservation_id": reservation_id, "status": "active",
            "expires_in_min": 15}


# ---------- 5.1.3 Активна поїздка ----------
class CreateTripRequest(BaseModel):
    car_id: int
    reservation_id: int | None = None  # якщо клієнт уже забронював


@app.post("/api/trips", status_code=201)
def create_trip(req: CreateTripRequest, response: Response):
    """
    Реалізує сценарій старту поїздки з п. 5.1.3 курсової: конвертує
    бронювання у поїздку через збережену процедуру register_new_trip
    (п. 5.3, Лістинг 31). Якщо клієнт не передав reservation_id —
    спершу створюється бронь (як у п. 5.1.2), потім одразу
    конвертується процедурою.

    Процедура register_new_trip:
      1. INSERT INTO trips зі status='in_progress'
      2. UPDATE cars SET status='in_trip', current_zone_id
      3. UPDATE reservations SET status='converted_to_trip'

    REST: POST /api/trips → 201 Created з Location-заголовком.
    """
    with db_cursor(commit=True) as cur:
        cur.execute(
            "SELECT trip_id FROM trips WHERE client_id = %s AND status='in_progress' LIMIT 1",
            (CURRENT_CLIENT_ID,),
        )
        if cur.fetchone():
            raise HTTPException(409, "У вас вже є активна поїздка")

        reservation_id = req.reservation_id
        if reservation_id is None:
            try:
                cur.execute(
                    """
                    INSERT INTO reservations (client_id, car_id, start_time, end_time, status)
                    VALUES (%s, %s, NOW(), DATE_ADD(NOW(), INTERVAL 15 MINUTE), 'active')
                    """,
                    (CURRENT_CLIENT_ID, req.car_id),
                )
                reservation_id = cur.lastrowid
            except pymysql.err.OperationalError as e:
                raise HTTPException(409, str(e.args[1] if len(e.args) > 1 else e))

        cur.execute("SELECT current_zone_id FROM cars WHERE car_id = %s", (req.car_id,))
        car = cur.fetchone()
        if not car:
            raise HTTPException(404, "Авто не знайдено")
        start_zone = car["current_zone_id"] or 1

        try:
            cur.execute(
                "CALL register_new_trip(%s, %s, @new_trip_id)",
                (reservation_id, start_zone),
            )
            cur.execute("SELECT @new_trip_id AS trip_id")
            trip_id = int(cur.fetchone()["trip_id"])
        except pymysql.err.OperationalError as e:
            raise HTTPException(409, str(e.args[1] if len(e.args) > 1 else e))

    response.headers["Location"] = f"/api/trips/{trip_id}"
    return {"trip_id": trip_id, "reservation_id": reservation_id,
            "status": "in_progress"}


@app.get("/api/trips/{trip_id}")
def get_trip(trip_id: int):
    """
    REST: GET /api/trips/{id} — конкретна поїздка з даними авто,
    тарифом та назвами зон. Використовується ActiveTripScreen
    після створення (POST /api/trips) і перед PATCH (завершення).
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT t.trip_id, t.client_id, t.car_id, t.start_zone_id, t.end_zone_id,
                   t.start_time, t.end_time, t.duration_min, t.distance_km,
                   t.total_cost, t.status,
                   c.license_plate,
                   cm.name  AS model_name,
                   b.name   AS brand_name,
                   tar.price_per_min, tar.price_per_hour, tar.price_per_day,
                   z.name   AS start_zone,
                   z2.name  AS end_zone
              FROM trips t
              JOIN cars c        ON c.car_id    = t.car_id
              JOIN car_models cm ON cm.model_id = c.model_id
              JOIN brands b      ON b.brand_id  = cm.brand_id
              JOIN tariffs tar   ON tar.tariff_id = c.tariff_id
              JOIN parking_zones z ON z.zone_id   = t.start_zone_id
              LEFT JOIN parking_zones z2 ON z2.zone_id = t.end_zone_id
             WHERE t.trip_id = %s
            """,
            (trip_id,),
        )
        row = cur.fetchone()
    if not row:
        raise HTTPException(404, "Поїздка не знайдена")
    return {
        "tripId": row["trip_id"],
        "carId": row["car_id"],
        "carBrand": f"{row['brand_name']} {row['model_name']}",
        "plate": row["license_plate"],
        "startedAt": row["start_time"].isoformat() if row["start_time"] else None,
        "startedAtTs": int(row["start_time"].timestamp() * 1000) if row["start_time"] else None,
        "pricePerMin": float(row["price_per_min"]),
        "pricePerHour": float(row["price_per_hour"]),
        "pricePerDay": float(row["price_per_day"]),
        "startZone": row["start_zone"],
        "endZone": row["end_zone"],
        "status": row["status"],
        "durationMin": int(row["duration_min"]) if row["duration_min"] is not None else None,
        "totalCost": float(row["total_cost"]) if row["total_cost"] is not None else None,
    }


class TripPatch(BaseModel):
    status: str
    end_zone_id: int | None = None


@app.patch("/api/trips/{trip_id}")
def patch_trip(trip_id: int, body: TripPatch):
    """
    Реалізує сценарій завершення поїздки з п. 5.1.3 курсової
    (Лістинги 27 і 28): спершу UPDATE trips з тривалістю,
    потім CALL calculate_trip_cost (п. 5.3, Лістинг 30) для розрахунку
    вартості як LEAST(per_min, per_hour, per_day), і остаточний UPDATE.

    Після UPDATE trips ... status='completed' автоматично спрацьовує
    тригер trg_after_trip_complete (п. 5.4): cars.status='available',
    cars.mileage += distance_km, cars.current_zone_id = end_zone_id.

    REST: PATCH /api/trips/{id} з body {"status":"completed", "end_zone_id":...}
    """
    if body.status not in ("completed", "cancelled"):
        raise HTTPException(422, "status має бути 'completed' або 'cancelled'")

    with db_cursor(commit=True) as cur:
        cur.execute(
            "SELECT client_id, start_zone_id, status FROM trips WHERE trip_id = %s",
            (trip_id,),
        )
        trip = cur.fetchone()
        if not trip:
            raise HTTPException(404, "Поїздка не знайдена")
        if trip["client_id"] != CURRENT_CLIENT_ID:
            raise HTTPException(403, "Чужа поїздка")
        if trip["status"] != "in_progress":
            raise HTTPException(409, f"Поїздка вже у статусі {trip['status']}")

        end_zone = body.end_zone_id or trip["start_zone_id"]

        if body.status == "cancelled":
            cur.execute(
                """
                UPDATE trips SET status='cancelled', end_time=NOW(),
                                 duration_min=GREATEST(1, TIMESTAMPDIFF(MINUTE, start_time, NOW())),
                                 distance_km=0, total_cost=0, end_zone_id=%s
                 WHERE trip_id=%s
                """,
                (end_zone, trip_id),
            )
            return {"trip_id": trip_id, "status": "cancelled"}

        # 1. Тривалість у секундах і хвилинах (для запису у trips.duration_min)
        cur.execute(
            """
            SELECT TIMESTAMPDIFF(SECOND, start_time, NOW()) AS sec,
                   c.tariff_id, t.price_per_min, t.price_per_hour, t.price_per_day
              FROM trips tr
              JOIN cars c    ON c.car_id    = tr.car_id
              JOIN tariffs t ON t.tariff_id = c.tariff_id
             WHERE tr.trip_id = %s
            """,
            (trip_id,),
        )
        info = cur.fetchone()
        duration_sec = max(1, int(info["sec"] or 1))
        duration_min = max(1, -(-duration_sec // 60))  # ceil
        ppm = float(info["price_per_min"])
        pph = float(info["price_per_hour"])
        ppd = float(info["price_per_day"])

        # 2. Виклик процедури calculate_trip_cost (п. 5.3, Лістинг 30) —
        #    академічна формула LEAST з цілими хвилинами; фіксується у
        #    duration_min для відповідності схемі курсової.
        cur.execute(
            "UPDATE trips SET duration_min = %s WHERE trip_id = %s",
            (duration_min, trip_id),
        )
        cur.execute("CALL calculate_trip_cost(%s, @rounded_cost)", (trip_id,))
        cur.execute("SELECT @rounded_cost AS cost")
        rounded_cost = float(cur.fetchone()["cost"])  # для аудиту/довідки

        # 3. Фактична сума платежу — секундна точність, та сама формула
        #    LEAST(per_min, per_hour, per_day), що в процедурі, але без
        #    округлення хвилин (як показано клієнту під час поїздки).
        cost_min = duration_sec / 60 * ppm
        cost_hour = -(-duration_min // 60) * pph
        cost_day = -(-duration_min // 1440) * ppd
        actual_cost = min(cost_min, cost_hour, cost_day)

        # Мінімум 15 хв (як показано на картці авто, 5.1.2): якщо клієнт
        # поїздив менше — оплачує 15-хвилинний мінімум за поточним тарифом.
        MIN_TRIP_MIN = 15
        min_charge = MIN_TRIP_MIN * ppm
        final_cost = round(max(actual_cost, min_charge), 2)

        # 4. Завершальний UPDATE
        cur.execute(
            """
            UPDATE trips
               SET status      = 'completed',
                   end_time    = NOW(),
                   total_cost  = %s,
                   distance_km = duration_min * 0.5,
                   end_zone_id = %s
             WHERE trip_id = %s AND status = 'in_progress'
            """,
            (final_cost, end_zone, trip_id),
        )

        # 4. Платіж за поїздку (тригер trg_audit_payment запише payment_audit)
        cur.execute(
            """
            INSERT INTO payments (client_id, trip_id, payment_type, amount,
                                  payment_method, status)
            VALUES (%s, %s, 'trip', %s, 'card', 'success')
            """,
            (CURRENT_CLIENT_ID, trip_id, final_cost),
        )

        # читаємо фінальні значення
        cur.execute(
            "SELECT duration_min, distance_km, total_cost FROM trips WHERE trip_id = %s",
            (trip_id,),
        )
        result = cur.fetchone()

    return {
        "trip_id": trip_id,
        "duration_min": int(result["duration_min"]),
        "distance_km": float(result["distance_km"]),
        "total_cost": float(result["total_cost"]),
        "status": "completed",
    }


# ---------- 5.1.4 Історія поїздок ----------
@app.get("/api/trips")
def trips_history(
    status: str | None = None,
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
):
    """
    Реалізує запит з п. 5.1.4 курсової: історія поїздок користувача
    з JOIN на cars+car_models+brands і парою parking_zones (стартова +
    кінцева зона), сортуванням за start_time DESC та пагінацією
    через LIMIT/OFFSET.

    REST: ?status=in_progress|completed|cancelled — фільтрація за статусом
    (за замовчуванням повертаються лише завершені і скасовані поїздки).
    Підтримується кома-список: ?status=completed,cancelled.
    """
    if status:
        statuses = [s.strip() for s in status.split(",") if s.strip()]
    else:
        statuses = ["completed", "cancelled"]

    placeholders = ", ".join(["%s"] * len(statuses))
    where = f"WHERE t.client_id = %s AND t.status IN ({placeholders})"
    params: list = [CURRENT_CLIENT_ID, *statuses]
    if q:
        where += (" AND (CONCAT(b.name, ' ', cm.name) LIKE %s "
                  " OR DATE_FORMAT(t.start_time, '%%d.%%m.%%Y') LIKE %s)")
        like = f"%{q}%"
        params.extend([like, like])

    sql = f"""
    SELECT  t.trip_id, t.start_time, t.end_time, t.duration_min,
            t.total_cost, t.status,
            b.name AS brand, cm.name AS model, c.license_plate,
            pz_start.name AS start_zone,
            pz_end.name   AS end_zone
    FROM    trips t
    JOIN    cars c           ON c.car_id        = t.car_id
    JOIN    car_models cm    ON cm.model_id     = c.model_id
    JOIN    brands b         ON b.brand_id      = cm.brand_id
    JOIN    parking_zones pz_start ON pz_start.zone_id = t.start_zone_id
    LEFT JOIN parking_zones pz_end ON pz_end.zone_id   = t.end_zone_id
    {where}
    ORDER BY t.start_time DESC
    LIMIT %s OFFSET %s
    """
    params.extend([limit, offset])

    with db_cursor() as cur:
        cur.execute(sql, params)
        rows = cur.fetchall()

    months_ua = ["", "січ", "лют", "бер", "кв", "тра", "чер",
                 "лип", "сер", "вер", "жов", "лис", "гру"]
    return [
        {
            "id": r["trip_id"],
            "car": f"{r['brand']} {r['model']}",
            "plate": r["license_plate"],
            "date": f"{r['start_time'].day} {months_ua[r['start_time'].month]} {r['start_time'].year}",
            "durationMin": int(r["duration_min"] or 0),
            "cost": float(r["total_cost"] or 0),
            "startZone": r["start_zone"],
            "endZone": r["end_zone"],
            "status": "Завершена" if r["status"] == "completed" else "Скасована",
        }
        for r in rows
    ]


# ---------- 5.1.5 Профіль ----------
@app.get("/api/me")
def me():
    """
    Реалізує блок 1 з п. 5.1.5 курсової: агрегатна статистика поїздок
    клієнта (total_trips, total_min, total_spent) + загальні дані з
    таблиці clients. Додатково — кількість несплачених штрафів через
    JOIN trips→fines (бо в fines немає client_id напряму).
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT client_id, full_name, phone, email,
                   DATE_FORMAT(birth_date, '%%Y-%%m-%%d') AS birth_date,
                   DATE_FORMAT(registered_at, '%%Y-%%m-%%d') AS registered_at,
                   status
              FROM clients WHERE client_id = %s
            """,
            (CURRENT_CLIENT_ID,),
        )
        client = cur.fetchone()
        if not client:
            raise HTTPException(404, f"client_id={CURRENT_CLIENT_ID} not found")

        cur.execute(
            """
            SELECT COUNT(*)                      AS total_trips,
                   COALESCE(SUM(duration_min),0) AS total_min,
                   COALESCE(SUM(distance_km), 0) AS total_km,
                   COALESCE(SUM(total_cost),  0) AS total_spent
              FROM trips
             WHERE client_id = %s AND status = 'completed'
            """,
            (CURRENT_CLIENT_ID,),
        )
        stats = cur.fetchone()

        cur.execute(
            """
            SELECT COUNT(*) AS unpaid,
                   COALESCE(SUM(amount), 0) AS unpaid_amount
              FROM fines f
              JOIN trips t ON t.trip_id = f.trip_id
             WHERE t.client_id = %s AND f.status = 'unpaid'
            """,
            (CURRENT_CLIENT_ID,),
        )
        fines = cur.fetchone()

    parts = client["full_name"].split()
    initials = "".join(p[0] for p in parts[:2]).upper() if parts else "??"

    return {
        "client_id": client["client_id"],
        "fullName": client["full_name"],
        "initials": initials,
        "phone": client["phone"],
        "email": client["email"],
        "status": "Активний" if client["status"] == "active" else client["status"],
        "statusRaw": client["status"],
        "tripsCount": int(stats["total_trips"]),
        "totalMin": int(stats["total_min"]),
        "totalKm": float(stats["total_km"]),
        "totalSpent": float(stats["total_spent"]),
        "finesCount": int(fines["unpaid"]),
        "finesAmount": float(fines["unpaid_amount"]),
    }


@app.get("/api/me/fines")
def my_fines():
    """
    Реалізує блок 2 з п. 5.1.5 курсової: несплачені штрафи клієнта
    через JOIN fines→trips (у fines немає client_id, тому йдемо
    через trip_id → trips.client_id).
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT f.fine_id, f.fine_type, f.amount, f.description,
                   DATE_FORMAT(f.issued_at, '%%d.%%m.%%Y') AS issued_date,
                   f.issued_at, f.status
              FROM fines f
              JOIN trips t ON t.trip_id = f.trip_id
             WHERE t.client_id = %s
             ORDER BY f.issued_at DESC
            """,
            (CURRENT_CLIENT_ID,),
        )
        return cur.fetchall()


@app.get("/api/payments")
def my_payments(limit: int = 20):
    """
    Реалізує блок 3 з п. 5.1.5 курсової: останні платежі клієнта
    (за замовчанням 20), з мітками типів платежу, відсортовані за
    paid_at DESC.
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT p.payment_id, p.payment_type, p.amount, p.payment_method,
                   p.status, p.paid_at,
                   CONCAT(b.name, ' ', cm.name) AS trip_label
              FROM payments p
              LEFT JOIN trips t      ON t.trip_id = p.trip_id
              LEFT JOIN cars c       ON c.car_id = t.car_id
              LEFT JOIN car_models cm ON cm.model_id = c.model_id
              LEFT JOIN brands b     ON b.brand_id  = cm.brand_id
             WHERE p.client_id = %s
             ORDER BY p.paid_at DESC
             LIMIT %s
            """,
            (CURRENT_CLIENT_ID, limit),
        )
        rows = cur.fetchall()

    months_ua = ["", "січ", "лют", "бер", "кв", "тра", "чер",
                 "лип", "сер", "вер", "жов", "лис", "гру"]
    label_by_type = {"trip": "Поїздка", "fine": "Штраф",
                     "deposit": "Депозит", "refund": "Повернення"}
    out = []
    for r in rows:
        d = r["paid_at"]
        out.append({
            "id": r["payment_id"],
            "date": f"{d.day} {months_ua[d.month]}",
            "amount": float(r["amount"]),
            "type": r["payment_type"],
            "typeLabel": label_by_type.get(r["payment_type"], r["payment_type"]),
            "method": r["payment_method"],
            "status": r["status"],
            "car": r["trip_label"],
            "sign": "-" if r["payment_type"] in ("trip", "fine") else "+",
        })
    return out


# ============================================================
# 5.2 Адмін-консоль оператора
# ============================================================

# ---------- 5.2 Дашборд (3 запити) ----------
@app.get("/api/admin/dashboard")
def admin_dashboard():
    """
    Реалізує дашборд з п. 5.2 курсової: три KPI-запити, які з'являються
    на головному екрані оператора:
      1. Виручка за добу (SUM total_cost для completed трипів сьогодні)
      2. Розподіл парку за статусами (GROUP BY cars.status)
      3. Кількість активних поїздок прямо зараз (COUNT in_progress)
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT COALESCE(SUM(total_cost), 0) AS revenue_today
              FROM trips
             WHERE status = 'completed' AND DATE(end_time) = CURDATE()
            """
        )
        revenue = cur.fetchone()

        cur.execute(
            "SELECT status, COUNT(*) AS qty FROM cars GROUP BY status"
        )
        by_status = cur.fetchall()

        cur.execute(
            "SELECT COUNT(*) AS live_trips FROM trips WHERE status = 'in_progress'"
        )
        live = cur.fetchone()

    return {
        "revenueToday": float(revenue["revenue_today"]),
        "byStatus": [
            {"status": r["status"], "statusUa": STATUS_UA.get(r["status"], r["status"]),
             "qty": int(r["qty"])}
            for r in by_status
        ],
        "liveTrips": int(live["live_trips"]),
    }


# ---------- 5.2 Список авто адмін ----------
@app.get("/api/admin/cars")
def admin_cars(
    status: str | None = None,
    brand_id: int | None = None,
    zone_id: int | None = None,
    limit: int = 50,
    offset: int = 0,
):
    """
    Реалізує запит з п. 5.2 курсової: список авто для адмін-консолі
    з опціональними фільтрами (status / brand_id / zone_id) у вигляді
    `(? IS NULL OR field = ?)`, сортуванням за brand+model
    і пагінацією через LIMIT/OFFSET.
    """
    sql = """
    SELECT  c.car_id, c.license_plate, c.status, c.mileage,
            b.name AS brand_name, cm.name AS model_name,
            pz.name AS zone_name, pz.zone_type
    FROM    cars c
    JOIN    car_models cm ON cm.model_id = c.model_id
    JOIN    brands     b  ON b.brand_id  = cm.brand_id
    LEFT JOIN parking_zones pz ON pz.zone_id = c.current_zone_id
    WHERE  (%s IS NULL OR c.status         = %s)
      AND  (%s IS NULL OR cm.brand_id      = %s)
      AND  (%s IS NULL OR c.current_zone_id = %s)
    ORDER BY b.name, cm.name
    LIMIT %s OFFSET %s
    """
    params = [status, status, brand_id, brand_id, zone_id, zone_id, limit, offset]
    with db_cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchall()


# ---------- 5.2 Тарифи з кількістю авто ----------
@app.get("/api/admin/tariffs")
def admin_tariffs():
    """
    Реалізує запит з п. 5.2 курсової: список тарифів із категорією
    та кількістю авто, які до них прив'язані. LEFT JOIN cars
    необхідний, аби тарифи без авто (нові) теж потрапляли у відповідь.
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT  t.tariff_id, t.name AS tariff_name, tc.name AS category,
                    t.price_per_min, t.price_per_hour, t.price_per_day,
                    COUNT(c.car_id) AS cars_assigned
            FROM    tariffs t
            JOIN    tariff_categories tc ON tc.category_id = t.category_id
            LEFT JOIN cars c             ON c.tariff_id    = t.tariff_id
            GROUP BY t.tariff_id, t.name, tc.name,
                     t.price_per_min, t.price_per_hour, t.price_per_day
            ORDER BY tc.name, t.price_per_min
            """
        )
        return cur.fetchall()


# ---------- 5.2 Клієнти ----------
@app.get("/api/admin/clients")
def admin_clients():
    """
    Реалізує запит з п. 5.2 курсової: реєстр клієнтів зі зведеною
    статистикою (кількість завершених поїздок, сума витрат,
    кількість несплачених штрафів). Сортування — спочатку клієнти
    з найбільшою кількістю несплачених штрафів (для роботи з
    проблемними акаунтами), далі за виручкою.
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT  cl.client_id, cl.full_name, cl.phone, cl.status,
                    COUNT(DISTINCT t.trip_id)        AS total_trips,
                    COALESCE(SUM(t.total_cost), 0)   AS total_spent,
                    SUM(CASE WHEN f.status='unpaid' THEN 1 ELSE 0 END) AS unpaid_fines
            FROM    clients cl
            LEFT JOIN trips t ON t.client_id = cl.client_id AND t.status='completed'
            LEFT JOIN fines f ON f.trip_id   = t.trip_id
            GROUP BY cl.client_id, cl.full_name, cl.phone, cl.status
            ORDER BY unpaid_fines DESC, total_spent DESC
            LIMIT 50
            """
        )
        rows = cur.fetchall()
    return [
        {
            "client_id": r["client_id"],
            "fullName": r["full_name"],
            "phone": r["phone"],
            "status": r["status"],
            "totalTrips": int(r["total_trips"]),
            "totalSpent": float(r["total_spent"]),
            "unpaidFines": int(r["unpaid_fines"] or 0),
        }
        for r in rows
    ]


# ---------- 5.2 Аналітика (3 запити) ----------
@app.get("/api/admin/analytics")
def admin_analytics():
    """
    Реалізує блок «Аналітика» з п. 5.2 курсової: три бізнес-показники
    для звіту керівнику:
      1. Місячна динаміка виручки (12 останніх місяців, GROUP BY YEAR/MONTH)
      2. Утилізація автопарку за 30 днів (SUM duration_min /
         (active_cars * 30 * 24 * 60))
      3. ТОП-10 клієнтів за виручкою
    """
    with db_cursor() as cur:
        # 1. Місячна динаміка
        cur.execute(
            """
            SELECT YEAR(end_time)  AS yr, MONTH(end_time) AS mo,
                   SUM(total_cost) AS revenue,
                   COUNT(*)        AS trips_cnt
              FROM trips
             WHERE status = 'completed'
             GROUP BY YEAR(end_time), MONTH(end_time)
             ORDER BY yr DESC, mo DESC
             LIMIT 12
            """
        )
        monthly = cur.fetchall()

        # 2. Утилізація 30 днів
        cur.execute(
            """
            SELECT  COALESCE(SUM(t.duration_min), 0) AS busy_min,
                    (SELECT COUNT(*) FROM cars WHERE status <> 'inactive')
                          * 30 * 24 * 60 AS total_min,
                    ROUND(100.0 * COALESCE(SUM(t.duration_min), 0) /
                         NULLIF(((SELECT COUNT(*) FROM cars WHERE status <> 'inactive')
                                 * 30 * 24 * 60), 0), 2) AS utilization_pct
              FROM trips t
             WHERE t.status = 'completed'
               AND t.end_time >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
            """
        )
        util = cur.fetchone()

        # 3. ТОП-10 клієнтів
        cur.execute(
            """
            SELECT  cl.client_id, cl.full_name,
                    SUM(t.total_cost) AS revenue
              FROM  clients cl
              JOIN  trips t ON t.client_id = cl.client_id
             WHERE  t.status = 'completed'
             GROUP BY cl.client_id, cl.full_name
             ORDER BY revenue DESC
             LIMIT 10
            """
        )
        top = cur.fetchall()

    return {
        "monthly": [
            {"year": int(r["yr"]), "month": int(r["mo"]),
             "revenue": float(r["revenue"] or 0),
             "tripsCount": int(r["trips_cnt"])}
            for r in monthly
        ],
        "utilization": {
            "busyMin": int(util["busy_min"] or 0),
            "totalMin": int(util["total_min"] or 0),
            "pct": float(util["utilization_pct"] or 0),
        },
        "topClients": [
            {"client_id": r["client_id"], "fullName": r["full_name"],
             "revenue": float(r["revenue"] or 0)}
            for r in top
        ],
    }


# ---------- 5.2 Дашборд: погодинне навантаження (макет ui_screen_06) ----------
@app.get("/api/admin/dashboard/hourly")
def dashboard_hourly():
    """
    Реалізує блок «Погодинне навантаження» з макета ui_screen_06 п. 5.2:
    кількість поїздок у розрізі годин доби (GROUP BY HOUR(start_time))
    за останні 30 днів. Повертає 24 значення (0…23 година).
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT HOUR(start_time) AS hr, COUNT(*) AS cnt
              FROM trips
             WHERE start_time >= DATE_SUB(NOW(), INTERVAL 30 DAY)
             GROUP BY HOUR(start_time)
            """
        )
        rows = {int(r["hr"]): int(r["cnt"]) for r in cur.fetchall()}
    return [{"hour": h, "count": rows.get(h, 0)} for h in range(24)]


# ============================================================
# 5.3 Адмін-операції через збережені процедури
# ============================================================

# ---------- 5.3 schedule_maintenance ----------
class MaintenanceRequest(BaseModel):
    service_type: str  # inspection | repair | wash | fuel | cleaning
    description: str | None = None


@app.post("/api/admin/cars/{car_id}/maintenance", status_code=201)
def schedule_maintenance(car_id: int, body: MaintenanceRequest, response: Response):
    """
    Реалізує сценарій з п. 5.3 курсової: переведення авто на технічне
    обслуговування через збережену процедуру schedule_maintenance
    (Лістинг 33). Процедура:
      1. Перевіряє що авто існує і не у поїздці
      2. INSERT INTO maintenance
      3. UPDATE cars SET status='maintenance'
    """
    with db_cursor(commit=True) as cur:
        try:
            cur.execute(
                "CALL schedule_maintenance(%s, %s, %s)",
                (car_id, body.service_type, body.description or ""),
            )
        except pymysql.err.OperationalError as e:
            raise HTTPException(409, str(e.args[1] if len(e.args) > 1 else e))
    response.headers["Location"] = f"/api/admin/cars/{car_id}"
    return {"car_id": car_id, "status": "maintenance",
            "service_type": body.service_type}


# ---------- 5.3 process_fine ----------
class FineRequest(BaseModel):
    fine_type: str  # speeding | parking | smoking | dirt | late_return
    amount: float
    description: str | None = None


@app.post("/api/admin/trips/{trip_id}/fines", status_code=201)
def issue_fine(trip_id: int, body: FineRequest, response: Response):
    """
    Реалізує сценарій з п. 5.3 курсової: реєстрація штрафу клієнту
    через збережену процедуру process_fine (Лістинг 32). Процедура:
      1. Перевіряє існування поїздки і коректність суми
      2. INSERT INTO fines
      3. Підраховує несплачені штрафи клієнта; при ≥3 — UPDATE clients
         SET status='blocked' (автоблокування недобросовісного клієнта).

    REST: POST /api/admin/trips/{trip_id}/fines → 201 Created.
    """
    with db_cursor(commit=True) as cur:
        try:
            cur.execute(
                "CALL process_fine(%s, %s, %s, %s)",
                (trip_id, body.fine_type, body.amount, body.description or ""),
            )
            # читаємо новостворений штраф
            cur.execute(
                """
                SELECT fine_id, fine_type, amount, status, issued_at
                  FROM fines WHERE trip_id = %s ORDER BY fine_id DESC LIMIT 1
                """,
                (trip_id,),
            )
            fine = cur.fetchone()
        except pymysql.err.OperationalError as e:
            raise HTTPException(409, str(e.args[1] if len(e.args) > 1 else e))
    response.headers["Location"] = f"/api/admin/fines/{fine['fine_id']}"
    return fine


# ---------- 5.3 verify_client_documents ----------
class VerifyRequest(BaseModel):
    decision: str  # approve | reject


@app.post("/api/admin/clients/{client_id}/verify")
def verify_client(client_id: int, body: VerifyRequest):
    """
    Реалізує сценарій з п. 5.3 курсової: рішення модератора щодо
    верифікації клієнта через збережену процедуру verify_client_documents
    (Лістинг 35). Процедура:
      1. Перевіряє що клієнт у статусі 'under_review'
      2. UPDATE clients SET status='active' (approve) або 'rejected' (reject)
    """
    if body.decision not in ("approve", "reject"):
        raise HTTPException(422, "decision має бути approve або reject")
    with db_cursor(commit=True) as cur:
        try:
            cur.execute(
                "CALL verify_client_documents(%s, %s)",
                (client_id, body.decision),
            )
            cur.execute(
                "SELECT client_id, full_name, status FROM clients WHERE client_id = %s",
                (client_id,),
            )
            client = cur.fetchone()
        except pymysql.err.OperationalError as e:
            raise HTTPException(409, str(e.args[1] if len(e.args) > 1 else e))
    return client


# ---------- 5.3 monthly_revenue_report ----------
@app.get("/api/admin/reports/monthly")
def monthly_revenue_report(year: int, month: int):
    """
    Реалізує звіт із п. 5.3 курсової: викликає збережену процедуру
    monthly_revenue_report (Лістинг 34) — формує виручку за вказаний
    рік+місяць у розрізі моделей авто (brand, model, trip_count,
    total_revenue, avg_duration_min, avg_cost). Сортується за
    total_revenue DESC.
    """
    with db_cursor() as cur:
        try:
            cur.execute("CALL monthly_revenue_report(%s, %s)", (year, month))
            rows = cur.fetchall()
        except pymysql.err.OperationalError as e:
            raise HTTPException(409, str(e.args[1] if len(e.args) > 1 else e))
    return [
        {
            "brand": r["brand_name"],
            "model": r["model_name"],
            "tripCount": int(r["trip_count"]),
            "totalRevenue": float(r["total_revenue"] or 0),
            "avgDurationMin": float(r["avg_duration_min"] or 0),
            "avgCost": float(r["avg_cost"] or 0),
        }
        for r in rows
    ]


# ---------- список клієнтів під ревью (для UI у п. 5.2) ----------
@app.get("/api/admin/clients/under-review")
def clients_under_review():
    """
    Допоміжний ендпоінт: список клієнтів зі статусом 'under_review'
    разом з їхніми водійськими посвідченнями. Використовується
    адмін-консоллю п. 5.2 для відображення черги модерації.
    """
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT c.client_id, c.full_name, c.phone, c.email,
                   DATE_FORMAT(c.registered_at, '%Y-%m-%d') AS registered_at,
                   l.series, l.number,
                   DATE_FORMAT(l.expiration_date, '%Y-%m-%d') AS expiration_date,
                   l.category
              FROM clients c
              LEFT JOIN driver_licenses l ON l.client_id = c.client_id
             WHERE c.status = 'under_review'
             ORDER BY c.registered_at
            """
        )
        return cur.fetchall()


# ============================================================
# Допоміжні (поза Розділом 5)
# ============================================================
@app.get("/api/payment-methods")
def payment_methods():
    """
    Хардкод — БД не зберігає прив'язані картки клієнта (поза курсовою).
    REST: окремий ресурс /api/payment-methods, не сабресурс /api/payments/{id}.
    """
    return [
        {"id": "card", "label": "Visa **** 4242", "primary": True},
        {"id": "google_pay", "label": "Google Pay", "primary": False},
        {"id": "apple_pay", "label": "Apple Pay", "primary": False},
    ]


@app.get("/api/zones")
def zones():
    """Список парковальних зон з кількістю доступних авто (для UI карти)."""
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT z.zone_id, z.name, z.address, z.latitude, z.longitude,
                   z.zone_type, z.capacity,
                   COUNT(c.car_id) AS car_count
              FROM parking_zones z
              LEFT JOIN cars c ON c.current_zone_id = z.zone_id
                              AND c.status = 'available'
             GROUP BY z.zone_id, z.name, z.address, z.latitude, z.longitude,
                      z.zone_type, z.capacity
             ORDER BY z.zone_id
            """
        )
        return cur.fetchall()


@app.get("/")
def root():
    return {"service": "carsharing-api", "client_id": CURRENT_CLIENT_ID}
