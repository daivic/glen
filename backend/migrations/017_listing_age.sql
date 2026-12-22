BEGIN;
-- Older ads have no reliable start date. A status check isn't a new listing.
ALTER TABLE properties ADD COLUMN listed_since date;
ALTER TABLE listing_channels ADD COLUMN tracked_live_since date;

CREATE FUNCTION glen_listing_start() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT NEW.is_available THEN
  NEW.listed_since := NULL;
 ELSIF TG_OP = 'INSERT' OR NOT OLD.is_available THEN
  NEW.listed_since := current_date;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER glen_listing_start BEFORE INSERT OR UPDATE OF is_available ON properties
 FOR EACH ROW EXECUTE FUNCTION glen_listing_start();

CREATE FUNCTION external_listing_start() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status <> 'Live' THEN
  NEW.tracked_live_since := NULL;
 ELSIF TG_OP = 'INSERT' OR OLD.status <> 'Live' THEN
  NEW.tracked_live_since := current_date;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER external_listing_start BEFORE INSERT OR UPDATE OF status ON listing_channels
 FOR EACH ROW EXECUTE FUNCTION external_listing_start();
COMMIT;
