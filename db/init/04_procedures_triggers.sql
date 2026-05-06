-- ============================================================
-- Курсова робота: База даних «Каршеринг»
-- Файл: 04_procedures_triggers.sql
-- Призначення: збережені процедури та тригери для автоматизації
--              типових бізнес-сценаріїв (розрахунок вартості,
--              реєстрація поїздки, штрафування з блокуванням,
--              планування ТО, місячний звіт виручки) та
--              підтримки цілісності даних.
-- СУБД: MySQL 8.0+
-- ============================================================

USE carsharing;

-- ------------------------------------------------------------
-- Допоміжна таблиця аудиту платежів
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_audit (
  audit_id      INT AUTO_INCREMENT PRIMARY KEY,
  payment_id    INT NOT NULL,
  client_id     INT NOT NULL,
  payment_type  VARCHAR(20) NOT NULL,
  amount        DECIMAL(10, 2) NOT NULL,
  status        VARCHAR(20) NOT NULL,
  recorded_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source_event  VARCHAR(20) NOT NULL DEFAULT 'INSERT'
);

-- ============================================================
-- 1. ПРОЦЕДУРИ
-- ============================================================

-- ------------------------------------------------------------
-- Процедура 1: calculate_trip_cost
-- Розраховує вартість поїздки за поточним тарифом авто,
-- обираючи найдешевшу комбінацію per_min / per_hour / per_day.
-- ------------------------------------------------------------
DELIMITER $$
DROP PROCEDURE IF EXISTS calculate_trip_cost$$
CREATE PROCEDURE calculate_trip_cost (
  IN  p_trip_id    INT,
  OUT p_total_cost DECIMAL(10, 2)
)
BEGIN
  DECLARE v_duration_min   INT;
  DECLARE v_tariff_id      INT;
  DECLARE v_price_min      DECIMAL(8, 2);
  DECLARE v_price_hour     DECIMAL(8, 2);
  DECLARE v_price_day      DECIMAL(8, 2);
  DECLARE v_cost_by_min    DECIMAL(10, 2);
  DECLARE v_cost_by_hour   DECIMAL(10, 2);
  DECLARE v_cost_by_day    DECIMAL(10, 2);

  -- Отримуємо тривалість поїздки та тариф авто
  SELECT t.duration_min, c.tariff_id
    INTO v_duration_min,  v_tariff_id
  FROM trips t
  JOIN cars  c ON c.car_id = t.car_id
  WHERE t.trip_id = p_trip_id;

  IF v_duration_min IS NULL OR v_duration_min <= 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Trip duration is missing or invalid';
  END IF;

  -- Зчитуємо ціни тарифу
  SELECT price_per_min, price_per_hour, price_per_day
    INTO v_price_min,    v_price_hour,   v_price_day
  FROM tariffs
  WHERE tariff_id = v_tariff_id;

  -- Три способи нарахування: похвилинний, погодинний, добовий
  SET v_cost_by_min  = v_duration_min * v_price_min;
  SET v_cost_by_hour = CEIL(v_duration_min / 60.0)   * v_price_hour;
  SET v_cost_by_day  = CEIL(v_duration_min / 1440.0) * v_price_day;

  -- Беремо мінімальну вартість (вигідно для клієнта)
  SET p_total_cost = LEAST(v_cost_by_min, v_cost_by_hour, v_cost_by_day);
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Процедура 2: register_new_trip
-- Перетворює активне бронювання на поїздку: створює запис у trips,
-- оновлює статус авто на 'in_trip' та закриває reservation.
-- ------------------------------------------------------------
DELIMITER $$
DROP PROCEDURE IF EXISTS register_new_trip$$
CREATE PROCEDURE register_new_trip (
  IN  p_reservation_id INT,
  IN  p_start_zone_id  INT,
  OUT p_trip_id        INT
)
BEGIN
  DECLARE v_client_id   INT;
  DECLARE v_car_id      INT;
  DECLARE v_status      VARCHAR(30);
  DECLARE v_car_status  VARCHAR(30);

  -- Перевірка існування та активності броні
  SELECT client_id, car_id, status
    INTO v_client_id, v_car_id, v_status
  FROM reservations
  WHERE reservation_id = p_reservation_id;

  IF v_client_id IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Reservation not found';
  END IF;

  IF v_status <> 'active' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Reservation is not active';
  END IF;

  -- Перевірка стану авто
  SELECT status INTO v_car_status FROM cars WHERE car_id = v_car_id;
  IF v_car_status NOT IN ('available', 'reserved') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Car is not in a startable state';
  END IF;

  -- Створення запису поїздки
  INSERT INTO trips (client_id, car_id, start_zone_id, start_time, status)
  VALUES (v_client_id, v_car_id, p_start_zone_id, NOW(), 'in_progress');

  SET p_trip_id = LAST_INSERT_ID();

  -- Оновлення статусу авто та броні
  UPDATE cars
     SET status = 'in_trip', current_zone_id = p_start_zone_id
   WHERE car_id = v_car_id;

  UPDATE reservations
     SET status = 'converted_to_trip'
   WHERE reservation_id = p_reservation_id;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Процедура 3: process_fine
-- Реєструє штраф клієнту за поїздкою. Якщо у клієнта стає
-- 3 і більше несплачених штрафів — автоматично блокує клієнта.
-- ------------------------------------------------------------
DELIMITER $$
DROP PROCEDURE IF EXISTS process_fine$$
CREATE PROCEDURE process_fine (
  IN p_trip_id     INT,
  IN p_fine_type   VARCHAR(20),
  IN p_amount      DECIMAL(10, 2),
  IN p_description TEXT
)
BEGIN
  DECLARE v_client_id    INT;
  DECLARE v_unpaid_count INT;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Fine amount must be greater than zero';
  END IF;

  -- Шукаємо клієнта поїздки
  SELECT client_id INTO v_client_id
  FROM trips
  WHERE trip_id = p_trip_id;

  IF v_client_id IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Trip not found';
  END IF;

  -- Створюємо штраф
  INSERT INTO fines (trip_id, fine_type, amount, description, status)
  VALUES (p_trip_id, p_fine_type, p_amount, p_description, 'unpaid');

  -- Підраховуємо несплачені штрафи клієнта
  SELECT COUNT(*) INTO v_unpaid_count
  FROM fines f
  JOIN trips t ON t.trip_id = f.trip_id
  WHERE t.client_id = v_client_id
    AND f.status    = 'unpaid';

  -- Якщо ≥ 3 — блокуємо клієнта
  IF v_unpaid_count >= 3 THEN
    UPDATE clients
       SET status = 'blocked'
     WHERE client_id = v_client_id;
  END IF;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Процедура 4: schedule_maintenance
-- Створює запис maintenance і переводить авто у статус 'maintenance'.
-- ------------------------------------------------------------
DELIMITER $$
DROP PROCEDURE IF EXISTS schedule_maintenance$$
CREATE PROCEDURE schedule_maintenance (
  IN p_car_id       INT,
  IN p_service_type VARCHAR(20),
  IN p_description  TEXT
)
BEGIN
  DECLARE v_status VARCHAR(30);

  SELECT status INTO v_status FROM cars WHERE car_id = p_car_id;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Car not found';
  END IF;
  IF v_status = 'in_trip' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Cannot schedule maintenance while car is in trip';
  END IF;

  INSERT INTO maintenance (car_id, service_type, start_date, description)
  VALUES (p_car_id, p_service_type, NOW(), p_description);

  UPDATE cars
     SET status = 'maintenance'
   WHERE car_id = p_car_id;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Процедура 5: monthly_revenue_report
-- Формує звіт виручки за вказаний рік+місяць у розрізі моделей авто.
-- ------------------------------------------------------------
DELIMITER $$
DROP PROCEDURE IF EXISTS monthly_revenue_report$$
CREATE PROCEDURE monthly_revenue_report (
  IN p_year  INT,
  IN p_month INT
)
BEGIN
  IF p_month < 1 OR p_month > 12 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Month must be between 1 and 12';
  END IF;

  SELECT
    b.name                       AS brand_name,
    cm.name                      AS model_name,
    COUNT(t.trip_id)             AS trip_count,
    SUM(t.total_cost)            AS total_revenue,
    ROUND(AVG(t.duration_min),1) AS avg_duration_min,
    ROUND(AVG(t.total_cost),2)   AS avg_cost
  FROM trips     t
  JOIN cars      c  ON c.car_id   = t.car_id
  JOIN car_models cm ON cm.model_id = c.model_id
  JOIN brands    b  ON b.brand_id = cm.brand_id
  WHERE t.status = 'completed'
    AND YEAR(t.end_time)  = p_year
    AND MONTH(t.end_time) = p_month
  GROUP BY b.brand_id, b.name, cm.model_id, cm.name
  ORDER BY total_revenue DESC;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Процедура 6: verify_client_documents
-- Рішення модератора щодо верифікації клієнта.
-- Викликається після ручного перегляду сканів водійського посвідчення.
-- Переводить акаунт зі стану 'under_review' у 'active' (approve)
-- або 'rejected' (reject). SIGNAL для невалідних переходів.
-- ------------------------------------------------------------
DELIMITER $$
DROP PROCEDURE IF EXISTS verify_client_documents$$
CREATE PROCEDURE verify_client_documents (
  IN p_client_id INT,
  IN p_decision  VARCHAR(10)
)
BEGIN
  DECLARE v_status VARCHAR(20);

  IF p_decision NOT IN ('approve', 'reject') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Decision must be approve or reject';
  END IF;

  SELECT status INTO v_status
  FROM clients
  WHERE client_id = p_client_id;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Client not found';
  END IF;
  IF v_status <> 'under_review' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Client is not under review';
  END IF;

  IF p_decision = 'approve' THEN
    UPDATE clients SET status = 'active'   WHERE client_id = p_client_id;
  ELSE
    UPDATE clients SET status = 'rejected' WHERE client_id = p_client_id;
  END IF;
END$$
DELIMITER ;


-- ============================================================
-- 2. ТРИГЕРИ
-- ============================================================

-- ------------------------------------------------------------
-- Тригер 1: trg_validate_reservation
-- Перевіряє перед вставкою бронювання:
--   * клієнт не заблокований
--   * авто доступне (available)
-- ------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS trg_validate_reservation$$
CREATE TRIGGER trg_validate_reservation
BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
  DECLARE v_client_status VARCHAR(20);
  DECLARE v_car_status    VARCHAR(20);

  SELECT status INTO v_client_status FROM clients WHERE client_id = NEW.client_id;
  IF v_client_status IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Client does not exist';
  END IF;
  IF v_client_status <> 'active' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Client is blocked or inactive';
  END IF;

  SELECT status INTO v_car_status FROM cars WHERE car_id = NEW.car_id;
  IF v_car_status IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Car does not exist';
  END IF;
  IF v_car_status <> 'available' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Car is not available for reservation';
  END IF;

  -- Заодно фіксуємо тимчасову резервацію
  UPDATE cars SET status = 'reserved' WHERE car_id = NEW.car_id;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Тригер 2: trg_after_trip_complete
-- Після UPDATE trips, якщо status переходить у 'completed':
--   * звільняє авто (status='available')
--   * додає пробіг (mileage += distance_km)
--   * оновлює поточну зону (current_zone_id = end_zone_id)
-- ------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS trg_after_trip_complete$$
CREATE TRIGGER trg_after_trip_complete
AFTER UPDATE ON trips
FOR EACH ROW
BEGIN
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    UPDATE cars
       SET status          = 'available',
           mileage         = mileage + COALESCE(NEW.distance_km, 0),
           current_zone_id = COALESCE(NEW.end_zone_id, current_zone_id)
     WHERE car_id = NEW.car_id;
  END IF;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Тригер 3: trg_check_block_client
-- Після INSERT у fines підраховує загальну кількість несплачених
-- штрафів клієнта; якщо >= 3 — блокує клієнта.
-- ------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS trg_check_block_client$$
CREATE TRIGGER trg_check_block_client
AFTER INSERT ON fines
FOR EACH ROW
BEGIN
  DECLARE v_client_id    INT;
  DECLARE v_unpaid_count INT;

  SELECT client_id INTO v_client_id
  FROM trips
  WHERE trip_id = NEW.trip_id;

  IF v_client_id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_unpaid_count
    FROM fines f
    JOIN trips t ON t.trip_id = f.trip_id
    WHERE t.client_id = v_client_id
      AND f.status    = 'unpaid';

    IF v_unpaid_count >= 3 THEN
      UPDATE clients
         SET status = 'blocked'
       WHERE client_id = v_client_id;
    END IF;
  END IF;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Тригер 4: trg_audit_payment
-- Після INSERT у payments:
--   * пише запис у payment_audit (для протоколу)
--   * якщо payment_type='fine' і платіж успішний — позначає
--     відповідний штраф як 'paid'
-- ------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS trg_audit_payment$$
CREATE TRIGGER trg_audit_payment
AFTER INSERT ON payments
FOR EACH ROW
BEGIN
  INSERT INTO payment_audit
    (payment_id, client_id, payment_type, amount, status, source_event)
  VALUES
    (NEW.payment_id, NEW.client_id, NEW.payment_type, NEW.amount, NEW.status, 'INSERT');

  IF NEW.payment_type = 'fine'
     AND NEW.status   = 'success'
     AND NEW.fine_id IS NOT NULL THEN
    UPDATE fines
       SET status = 'paid'
     WHERE fine_id = NEW.fine_id;
  END IF;
END$$
DELIMITER ;


-- ------------------------------------------------------------
-- Тригер 5: trg_payment_link_check_insert
-- Перед INSERT у payments перевіряє:
--   * платіж типу 'trip' мусить мати trip_id IS NOT NULL
--   * платіж типу 'fine' мусить мати fine_id IS NOT NULL
-- Замінює неможливий у MySQL 8 CHECK на FK-стовпцях (Error 3823).
-- ------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS trg_payment_link_check_insert$$
CREATE TRIGGER trg_payment_link_check_insert
BEFORE INSERT ON payments
FOR EACH ROW
BEGIN
  IF NEW.payment_type = 'trip' AND NEW.trip_id IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Payment of type trip must reference a trip_id';
  END IF;
  IF NEW.payment_type = 'fine' AND NEW.fine_id IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Payment of type fine must reference a fine_id';
  END IF;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Тригер 6: trg_payment_link_check_update
-- Аналогічна перевірка при UPDATE payments.
-- ------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS trg_payment_link_check_update$$
CREATE TRIGGER trg_payment_link_check_update
BEFORE UPDATE ON payments
FOR EACH ROW
BEGIN
  IF NEW.payment_type = 'trip' AND NEW.trip_id IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Payment of type trip must reference a trip_id';
  END IF;
  IF NEW.payment_type = 'fine' AND NEW.fine_id IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Payment of type fine must reference a fine_id';
  END IF;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Тригер 7: trg_after_license_insert
-- Після INSERT валідного водійського посвідчення переводить
-- свіжо зареєстрованого клієнта зі стану 'pending' у 'under_review'
-- (поданий на верифікацію). Прострочений документ не активує тригер.
-- ------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS trg_after_license_insert$$
CREATE TRIGGER trg_after_license_insert
AFTER INSERT ON driver_licenses
FOR EACH ROW
BEGIN
  IF NEW.expiration_date > CURDATE() THEN
    UPDATE clients
       SET status = 'under_review'
     WHERE client_id = NEW.client_id
       AND status    = 'pending';
  END IF;
END$$
DELIMITER ;


-- ============================================================
-- 3. ПРИКЛАДИ ВИКЛИКІВ (опціонально, для перевірки)
-- ============================================================
-- SET @cost := NULL;
-- CALL calculate_trip_cost(1, @cost);
-- SELECT @cost AS computed_cost;

-- SET @new_trip := NULL;
-- CALL register_new_trip(1, 3, @new_trip);
-- SELECT @new_trip AS new_trip_id;

-- CALL process_fine(2, 'speeding', 350.00, 'Перевищення на 25 км/год');

-- CALL schedule_maintenance(4, 'inspection', 'Планове ТО за пробігом');

-- CALL monthly_revenue_report(2025, 10);
