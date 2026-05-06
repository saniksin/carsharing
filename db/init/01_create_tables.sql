-- ============================================================
-- Курсова робота: База даних «Каршеринг»
-- Файл: 01_create_tables.sql
-- Призначення: створення схеми бази даних, 13 таблиць,
--              обмежень цілісності та індексів.
-- СУБД: MySQL 8.0+
-- ============================================================

CREATE DATABASE IF NOT EXISTS carsharing
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE carsharing;

-- 1. clients — клієнти сервісу
CREATE TABLE clients (
  client_id      INT AUTO_INCREMENT PRIMARY KEY,
  full_name      VARCHAR(255) NOT NULL,
  phone          VARCHAR(20)  NOT NULL UNIQUE,
  email          VARCHAR(255) NOT NULL UNIQUE,
  birth_date     DATE         NOT NULL,
  registered_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status         ENUM('pending', 'under_review', 'rejected', 'active', 'blocked', 'inactive') NOT NULL DEFAULT 'pending'
);

-- 2. driver_licenses — водійські посвідчення
CREATE TABLE driver_licenses (
  license_id      INT AUTO_INCREMENT PRIMARY KEY,
  client_id       INT NOT NULL,
  series          VARCHAR(10) NOT NULL,
  number          VARCHAR(20) NOT NULL,
  issue_date      DATE NOT NULL,
  expiration_date DATE NOT NULL,
  category        SET('A', 'B', 'BE', 'C', 'CE', 'D', 'DE') NOT NULL DEFAULT 'B',
  CONSTRAINT fk_license_client FOREIGN KEY (client_id) REFERENCES clients(client_id) ON DELETE CASCADE,
  CONSTRAINT uk_license_series_number UNIQUE (series, number),
  CONSTRAINT chk_license_dates CHECK (expiration_date > issue_date)
);

-- 3. brands — марки автомобілів
CREATE TABLE brands (
  brand_id  INT AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(100) NOT NULL UNIQUE,
  country   VARCHAR(100)
);

-- 4. car_models — моделі автомобілів
CREATE TABLE car_models (
  model_id   INT AUTO_INCREMENT PRIMARY KEY,
  brand_id   INT NOT NULL,
  name       VARCHAR(100) NOT NULL,
  body_type  ENUM('sedan', 'hatchback', 'crossover', 'suv', 'minivan', 'coupe', 'wagon'),
  fuel_type  ENUM('petrol', 'diesel', 'hybrid', 'electric') NOT NULL,
  seats      TINYINT NOT NULL CHECK (seats BETWEEN 2 AND 9),
  CONSTRAINT fk_model_brand FOREIGN KEY (brand_id) REFERENCES brands(brand_id),
  CONSTRAINT uk_model UNIQUE (brand_id, name)
);

-- 5. tariff_categories — категорії тарифів
CREATE TABLE tariff_categories (
  category_id  INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(50) NOT NULL UNIQUE,
  description  TEXT
);

-- 6. tariffs — тарифні плани
CREATE TABLE tariffs (
  tariff_id              INT AUTO_INCREMENT PRIMARY KEY,
  category_id            INT NOT NULL,
  name                   VARCHAR(100) NOT NULL,
  price_per_min          DECIMAL(8,2) NOT NULL CHECK (price_per_min >= 0),
  price_per_hour         DECIMAL(8,2) NOT NULL CHECK (price_per_hour >= 0),
  price_per_day          DECIMAL(8,2) NOT NULL CHECK (price_per_day >= 0),
  reserve_price_per_min  DECIMAL(8,2) NOT NULL DEFAULT 0,
  start_date             DATE NOT NULL,
  CONSTRAINT fk_tariff_category FOREIGN KEY (category_id) REFERENCES tariff_categories(category_id)
);

-- 7. parking_zones — парковальні зони
CREATE TABLE parking_zones (
  zone_id           INT AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(255) NOT NULL,
  address           VARCHAR(500) NOT NULL,
  latitude          DECIMAL(10, 7) NOT NULL,
  longitude         DECIMAL(10, 7) NOT NULL,
  boundary_radius_m INT NOT NULL DEFAULT 50 CHECK (boundary_radius_m > 0),
  capacity          INT NOT NULL CHECK (capacity >= 0),
  zone_type         ENUM('hub', 'dropoff', 'free_floating') NOT NULL
);

-- 8. cars — автомобілі парку
CREATE TABLE cars (
  car_id                 INT AUTO_INCREMENT PRIMARY KEY,
  vin                    CHAR(17) NOT NULL UNIQUE,
  license_plate          VARCHAR(20) NOT NULL UNIQUE,
  model_id               INT NOT NULL,
  tariff_id              INT NOT NULL,
  current_zone_id        INT,
  year                   YEAR NOT NULL,
  color                  VARCHAR(50),
  mileage                INT NOT NULL DEFAULT 0 CHECK (mileage >= 0),
  status                 ENUM('available', 'reserved', 'in_trip', 'maintenance', 'inactive') NOT NULL DEFAULT 'available',
  insurance_valid_until  DATE NULL,
  inspection_valid_until DATE NULL,
  service_interval_km    INT NOT NULL DEFAULT 10000 CHECK (service_interval_km > 0),
  CONSTRAINT fk_car_model FOREIGN KEY (model_id)        REFERENCES car_models(model_id),
  CONSTRAINT fk_car_tariff FOREIGN KEY (tariff_id)      REFERENCES tariffs(tariff_id),
  CONSTRAINT fk_car_zone FOREIGN KEY (current_zone_id)  REFERENCES parking_zones(zone_id) ON DELETE SET NULL
);

-- 9. reservations — короткострокові бронювання авто
CREATE TABLE reservations (
  reservation_id  INT AUTO_INCREMENT PRIMARY KEY,
  client_id       INT NOT NULL,
  car_id          INT NOT NULL,
  start_time      DATETIME NOT NULL,
  end_time        DATETIME NOT NULL,
  status          ENUM('active', 'expired', 'cancelled', 'converted_to_trip') NOT NULL DEFAULT 'active',
  CONSTRAINT fk_reserv_client FOREIGN KEY (client_id) REFERENCES clients(client_id),
  CONSTRAINT fk_reserv_car    FOREIGN KEY (car_id)    REFERENCES cars(car_id),
  CONSTRAINT chk_reserv_times CHECK (end_time > start_time)
);

-- 10. trips — поїздки
CREATE TABLE trips (
  trip_id        INT AUTO_INCREMENT PRIMARY KEY,
  client_id      INT NOT NULL,
  car_id         INT NOT NULL,
  start_zone_id  INT NOT NULL,
  end_zone_id    INT,
  start_time     DATETIME NOT NULL,
  end_time       DATETIME,
  duration_min   INT,
  distance_km    DECIMAL(8, 2),
  total_cost     DECIMAL(10, 2),
  status         ENUM('in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'in_progress',
  CONSTRAINT fk_trip_client     FOREIGN KEY (client_id)     REFERENCES clients(client_id),
  CONSTRAINT fk_trip_car        FOREIGN KEY (car_id)        REFERENCES cars(car_id),
  CONSTRAINT fk_trip_start_zone FOREIGN KEY (start_zone_id) REFERENCES parking_zones(zone_id),
  CONSTRAINT fk_trip_end_zone   FOREIGN KEY (end_zone_id)   REFERENCES parking_zones(zone_id)
);

-- 11. fines — штрафи
CREATE TABLE fines (
  fine_id     INT AUTO_INCREMENT PRIMARY KEY,
  trip_id     INT NOT NULL,
  fine_type   ENUM('speeding', 'parking', 'smoking', 'dirt', 'late_return') NOT NULL,
  amount      DECIMAL(10, 2) NOT NULL CHECK (amount > 0),
  description TEXT,
  issued_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status      ENUM('unpaid', 'paid', 'disputed') NOT NULL DEFAULT 'unpaid',
  CONSTRAINT fk_fine_trip FOREIGN KEY (trip_id) REFERENCES trips(trip_id) ON DELETE CASCADE
);

-- 12. maintenance — технічне обслуговування
CREATE TABLE maintenance (
  maintenance_id INT AUTO_INCREMENT PRIMARY KEY,
  car_id         INT NOT NULL,
  service_type   ENUM('inspection', 'repair', 'wash', 'fuel', 'cleaning') NOT NULL,
  start_date     DATETIME NOT NULL,
  end_date       DATETIME,
  cost           DECIMAL(10, 2),
  description    TEXT,
  CONSTRAINT fk_maint_car FOREIGN KEY (car_id) REFERENCES cars(car_id) ON DELETE CASCADE
);

-- 13. payments — платежі
CREATE TABLE payments (
  payment_id     INT AUTO_INCREMENT PRIMARY KEY,
  client_id      INT NOT NULL,
  trip_id        INT,
  fine_id        INT,
  payment_type   ENUM('trip', 'fine', 'deposit', 'refund') NOT NULL,
  amount         DECIMAL(10, 2) NOT NULL,
  payment_method ENUM('card', 'google_pay', 'apple_pay', 'balance') NOT NULL,
  paid_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status         ENUM('success', 'pending', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
  CONSTRAINT fk_pay_client FOREIGN KEY (client_id) REFERENCES clients(client_id),
  CONSTRAINT fk_pay_trip   FOREIGN KEY (trip_id)   REFERENCES trips(trip_id) ON DELETE SET NULL,
  CONSTRAINT fk_pay_fine   FOREIGN KEY (fine_id)   REFERENCES fines(fine_id) ON DELETE SET NULL
  -- chk_pay_link вилучено: MySQL 8 забороняє CHECK на FK-колонках (Error 3823).
  -- Логіка реалізована через тригер trg_payment_link_check (BEFORE INSERT/UPDATE).
);

-- Індекси для пришвидшення часто-вживаних запитів
CREATE INDEX idx_trips_client      ON trips(client_id);
CREATE INDEX idx_trips_car         ON trips(car_id);
CREATE INDEX idx_trips_start_time  ON trips(start_time);
CREATE INDEX idx_payments_client   ON payments(client_id);
CREATE INDEX idx_cars_status       ON cars(status);
CREATE INDEX idx_fines_status      ON fines(status);
