CREATE TABLE IF NOT EXISTS bookings (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL, phone TEXT NOT NULL, service TEXT NOT NULL, price REAL NOT NULL,
 date TEXT NOT NULL, time TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'agendado', created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_appointment ON bookings(date,time) WHERE status != 'cancelado';
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(date);
-- Cada atendimento ocupa 60 minutos. Impede horários sobrepostos, inclusive quando
-- dois clientes tentam reservar em sequência com diferença de apenas 30 minutos.
CREATE TRIGGER IF NOT EXISTS prevent_overlapping_booking
BEFORE INSERT ON bookings
WHEN NEW.status != 'cancelado'
BEGIN
 SELECT CASE WHEN EXISTS (
  SELECT 1 FROM bookings b
  WHERE b.date=NEW.date AND b.status!='cancelado'
    AND ABS((CAST(substr(b.time,1,2) AS INTEGER)*60 + CAST(substr(b.time,4,2) AS INTEGER)) -
            (CAST(substr(NEW.time,1,2) AS INTEGER)*60 + CAST(substr(NEW.time,4,2) AS INTEGER))) < 60
 ) THEN RAISE(ABORT, 'Horário ocupado: atendimento de uma hora') END;
END;
