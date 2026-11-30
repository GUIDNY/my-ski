-- A direct flight an admin typed in (when Google Flights did not give one).
-- Seen only through its id, carried by the link or saved on the quote.
CREATE TABLE IF NOT EXISTS manual_flights (
  id          text PRIMARY KEY,
  airport     text NOT NULL CHECK (airport IN ('GVA', 'LYS')),
  checkin     date NOT NULL,
  checkout    date NOT NULL,
  price_eur   numeric NOT NULL CHECK (price_eur > 0), -- as found, before our margin (lib/flight-margin)
  airline     text,
  out_depart  text,
  out_arrive  text,
  ret_depart  text,
  ret_arrive  text,
  created_by  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE manual_flights ENABLE ROW LEVEL SECURITY; -- no policies: only the server reads and writes
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS manual_flight text REFERENCES manual_flights(id);
NOTIFY pgrst, 'reload schema';
