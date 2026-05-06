-- ============================================================
-- Курсова робота: База даних «Каршеринг»
-- Файл: 02_insert_data.sql
-- Призначення: наповнення таблиць тестовими даними.
-- Порядок INSERT відповідає FK-залежностям:
--   clients -> driver_licenses
--   brands -> car_models
--   tariff_categories -> tariffs
--   parking_zones -> cars (зі зв'язками на car_models, tariffs)
--   reservations, trips -> fines, payments -> maintenance
-- ============================================================

USE carsharing;

-- 1. clients
INSERT INTO clients (full_name, phone, email, birth_date, registered_at, status) VALUES
('Іваненко Іван Володимирович', '+380671234567', 'ivanenko@example.com', '1990-05-12', '2026-01-15 10:20:00', 'active'),
('Петренко Олена Сергіївна',    '+380501112233', 'petrenko@example.com','1988-11-03', '2026-02-04 14:05:00', 'active'),
('Коваль Сергій Петрович',      '+380632223344', 'koval@example.com',   '1995-03-14', '2026-03-22 09:48:00', 'active'),
('Мельник Анна Олексіївна',     '+380933334455', 'melnyk@example.com',  '1992-07-29', '2026-03-30 18:30:00', 'active'),
('Шевченко Дмитро Андрійович',  '+380974445566', 'shevchenko@example.com','1985-09-17', '2026-04-10 11:15:00', 'blocked');

-- 2. driver_licenses
INSERT INTO driver_licenses (client_id, series, number, issue_date, expiration_date, category) VALUES
(1, 'ВКА', '123456', '2018-05-20', '2028-05-20', 'B'),
(2, 'ВКВ', '654321', '2019-09-10', '2029-09-10', 'B,BE'),
(3, 'ВКВ', '789012', '2020-02-15', '2030-02-15', 'B'),
(4, 'ВКА', '345678', '2021-06-30', '2031-06-30', 'B,C,CE'),
(5, 'ВКВ', '901234', '2017-12-12', '2027-12-12', 'B,C,D,DE');

-- 3. brands
INSERT INTO brands (name, country) VALUES
('Toyota',     'Японія'),
('BMW',        'Німеччина'),
('Volkswagen', 'Німеччина'),
('Renault',    'Франція'),
('Hyundai',    'Республіка Корея');

-- 4. car_models
INSERT INTO car_models (brand_id, name, body_type, fuel_type, seats) VALUES
(1, 'Camry',     'sedan',     'hybrid',   5),
(1, 'Corolla',   'sedan',     'petrol',   5),
(2, 'X3',        'crossover', 'diesel',   5),
(2, '3 Series',  'sedan',     'petrol',   5),
(3, 'Golf',      'hatchback', 'petrol',   5),
(3, 'Passat',    'sedan',     'diesel',   5),
(4, 'Clio',      'hatchback', 'petrol',   5),
(5, 'Solaris',   'sedan',     'petrol',   5);

-- 5. tariff_categories
INSERT INTO tariff_categories (name, description) VALUES
('Економ',  'Базовий тариф для коротких поїздок містом'),
('Комфорт', 'Тариф для авто середнього класу з підвищеним рівнем оснащення'),
('Преміум', 'Тариф для бізнес- і кросовер-сегменту, обладнання повного циклу');

-- 6. tariffs (по 2 на категорію — денний і нічний/спеціальний)
INSERT INTO tariffs (category_id, name, price_per_min, price_per_hour, price_per_day, reserve_price_per_min, start_date) VALUES
(1, 'Економ День',    4.50, 199.00, 1290.00, 1.50, '2026-01-01'),
(1, 'Економ Ніч',     3.20, 149.00,  990.00, 1.20, '2026-01-01'),
(2, 'Комфорт День',   6.50, 289.00, 1790.00, 2.00, '2026-01-01'),
(2, 'Комфорт Ніч',    5.00, 219.00, 1390.00, 1.80, '2026-01-01'),
(3, 'Преміум День',   9.50, 399.00, 2490.00, 3.00, '2026-01-01'),
(3, 'Преміум Ніч',    7.50, 319.00, 1990.00, 2.50, '2026-01-01');

-- 7. parking_zones (5 зон у Києві)
INSERT INTO parking_zones (name, address, latitude, longitude, boundary_radius_m, capacity, zone_type) VALUES
('Майдан',              'м. Київ, Майдан Незалежності, 1',           50.4501000, 30.5234000,   50, 12, 'hub'),
('Центральний вокзал',  'м. Київ, вул. Вокзальна, 1',                50.4391000, 30.4877000,   80, 20, 'hub'),
('Аеропорт Бориспіль',  'м. Бориспіль, термінал D',                  50.3450000, 30.8947000,  200, 30, 'hub'),
('Оболонь',             'м. Київ, просп. Героїв Сталінграда, 14',    50.5025000, 30.4956000,  300, 15, 'dropoff'),
('Виноградар',          'м. Київ, просп. Свободи, 24',               50.5235000, 30.4310000,  300, 10, 'dropoff');

-- 8. cars (12 автомобілів)
INSERT INTO cars (vin, license_plate, model_id, tariff_id, current_zone_id, year, color, mileage, status,
                  insurance_valid_until, inspection_valid_until, service_interval_km) VALUES
('JT2BF22K1W0123456', 'AA1234AA', 1, 3, 1, 2022, 'білий',     12450, 'available',   '2026-09-15', '2026-12-20', 10000),
('JT2BF22K1W0123457', 'AA1235AA', 1, 3, 2, 2021, 'сірий',     18230, 'available',   '2026-05-30', '2026-07-10', 10000),
('JTNBE40K203456789', 'AA2345AA', 2, 1, 4, 2023, 'червоний',   8400, 'available',   '2027-02-12', '2027-03-25', 10000),
('JTNBE40K203456790', 'AA2346AA', 2, 1, 5, 2020, 'синій',     22150, 'maintenance', '2026-08-22', '2026-11-15', 10000),
('WBAFE82089L123456', 'AA3456AA', 3, 5, 3, 2023, 'чорний',     5210, 'available',   '2027-01-08', '2027-04-18', 15000),
('WBAFE82089L123457', 'AA3457AA', 3, 5, 1, 2022, 'білий',     16800, 'reserved',    '2026-10-04', '2026-09-22', 15000),
('WBAFE82089L998877', 'AA3458AA', 4, 5, 2, 2024, 'синій',      3120, 'available',   '2027-03-19', '2027-06-30', 15000),
('WVWZZZ1KZ7W654321', 'AA4567AA', 5, 1, 4, 2019, 'жовтий',    27500, 'available',   '2026-06-12', '2026-05-25', 10000),
('WVWZZZ3CZBE112233', 'AA4568AA', 6, 3, 3, 2021, 'чорний',    19350, 'in_trip',     '2026-11-28', '2026-08-14', 12000),
('VF1BR1B0H40123456', 'AA5678AA', 7, 1, 5, 2018, 'червоний',  31250, 'available',   '2026-07-05', '2026-06-18', 10000),
('VF1BR1B0H40123457', 'AA5679AA', 7, 2, 1, 2020, 'білий',     15600, 'available',   '2027-01-30', '2027-02-28', 10000),
('KMHCT41DAGU012345', 'AA6789AA', 8, 1, 2, 2022, 'сірий',     11020, 'available',   '2026-12-10', '2026-10-08', 10000);

-- 9. reservations (3 бронювання)
INSERT INTO reservations (client_id, car_id, start_time, end_time, status) VALUES
(1, 6, '2026-04-29 18:30:00', '2026-04-29 19:00:00', 'active'),
(2, 3, '2026-04-25 09:00:00', '2026-04-25 09:30:00', 'converted_to_trip'),
(3, 8, '2026-04-15 14:00:00', '2026-04-15 14:20:00', 'expired');

-- 10. trips (6 поїздок: 3 завершені, 2 in_progress, 1 cancelled)
INSERT INTO trips (client_id, car_id, start_zone_id, end_zone_id, start_time, end_time, duration_min, distance_km, total_cost, status) VALUES
(1, 1, 1, 4, '2026-04-10 09:15:00', '2026-04-10 09:55:00', 40, 14.20, 260.00, 'completed'),
(2, 3, 2, 5, '2026-04-12 12:30:00', '2026-04-12 13:25:00', 55, 18.50, 247.50, 'completed'),
(3, 5, 3, 1, '2026-04-18 16:00:00', '2026-04-18 17:15:00', 75, 33.10, 712.50, 'completed'),
(4, 9, 3, NULL, '2026-04-30 08:45:00', NULL, NULL, NULL, NULL, 'in_progress'),
(2, 11, 1, NULL, '2026-04-30 10:05:00', NULL, NULL, NULL, NULL, 'in_progress'),
(5, 4, 4, 4, '2026-03-22 19:00:00', '2026-03-22 19:05:00',  5,  0.40,  22.50, 'cancelled');

-- 11. fines (2 штрафи)
INSERT INTO fines (trip_id, fine_type, amount, description, issued_at, status) VALUES
(1, 'speeding', 510.00, 'Перевищення швидкості на 25 км/год у межах міста', '2026-04-10 10:30:00', 'unpaid'),
(3, 'dirt',     250.00, 'Повернення авто із сильним забрудненням салону',   '2026-04-18 17:40:00', 'paid');

-- 12. maintenance (4 цикли ТО)
INSERT INTO maintenance (car_id, service_type, start_date, end_date, cost, description) VALUES
(4,  'repair',     '2026-04-20 09:00:00', '2026-04-22 18:00:00', 4250.00, 'Заміна гальмівних колодок та диска переднього лівого'),
(2,  'inspection', '2026-04-05 10:00:00', '2026-04-05 12:30:00',  900.00, 'Планове ТО після пробігу 18 000 км'),
(8,  'wash',       '2026-04-28 14:00:00', '2026-04-28 14:45:00',  150.00, 'Зовнішнє та внутрішнє миття'),
(10, 'cleaning',   '2026-04-29 11:00:00', '2026-04-29 11:40:00',  220.00, 'Хімчистка салону після забруднення');

-- 13. payments (8 платежів)
INSERT INTO payments (client_id, trip_id, fine_id, payment_type, amount, payment_method, paid_at, status) VALUES
(1, 1,    NULL, 'trip',    260.00,  'card',       '2026-04-10 09:56:00', 'success'),
(2, 2,    NULL, 'trip',    247.50,  'google_pay', '2026-04-12 13:26:00', 'success'),
(3, 3,    NULL, 'trip',    712.50,  'card',       '2026-04-18 17:16:00', 'success'),
(3, NULL, 2,    'fine',    250.00,  'card',       '2026-04-19 10:00:00', 'success'),
(5, 6,    NULL, 'trip',     22.50,  'apple_pay',  '2026-03-22 19:06:00', 'success'),
(1, NULL, NULL, 'deposit', 1000.00, 'card',       '2026-01-15 10:25:00', 'success'),
(4, NULL, NULL, 'deposit', 1000.00, 'card',       '2026-03-30 18:35:00', 'success'),
(2, NULL, NULL, 'refund',   100.00, 'balance',    '2026-04-13 09:00:00', 'success');
