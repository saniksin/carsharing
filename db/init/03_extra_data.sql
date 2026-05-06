-- ============================================================
-- Додаткові тестові дані для демонстрації процедур розділу 5.3
-- Призначення: 2 клієнти у статусі 'under_review' для тестування
--              процедури verify_client_documents.
-- ============================================================

USE carsharing;

-- 2 клієнти, що подали документи й чекають модерації
INSERT INTO clients (full_name, phone, email, birth_date, registered_at, status) VALUES
('Бондаренко Марія Юріївна', '+380632001122', 'bondarenko@example.com', '1993-04-22', '2026-04-30 12:00:00', 'under_review'),
('Гриценко Андрій Васильович', '+380502003344', 'grytsenko@example.com', '1989-08-08', '2026-05-01 09:30:00', 'under_review');

-- їхні водійські посвідчення (тригер trg_after_license_insert переведе у under_review,
-- але вони вже у under_review — не страшно)
INSERT INTO driver_licenses (client_id, series, number, issue_date, expiration_date, category) VALUES
(6, 'ВКА', '111222', '2022-03-15', '2032-03-15', 'B'),
(7, 'ВКВ', '333444', '2020-07-01', '2030-07-01', 'B,BE');
