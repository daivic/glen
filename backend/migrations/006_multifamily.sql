BEGIN;
CREATE TABLE unit_groups (
 property_id uuid PRIMARY KEY REFERENCES properties ON DELETE CASCADE,
 host_id uuid NOT NULL REFERENCES users, building varchar(90) NOT NULL, unit varchar(32) NOT NULL
);
CREATE UNIQUE INDEX unit_number ON unit_groups(host_id,lower(building),lower(unit));
CREATE TABLE building_models (
 host_id uuid REFERENCES users, building varchar(90), model jsonb NOT NULL,
 updated date DEFAULT current_date, PRIMARY KEY(host_id,building)
);
CREATE TABLE listing_channels (
 property_id uuid REFERENCES properties ON DELETE CASCADE,
 channel varchar(50), status text NOT NULL CHECK(status IN ('Draft','Live','Paused','Removed')),
 url varchar(1024) NOT NULL, snapshot jsonb NOT NULL, checked date DEFAULT current_date,
 PRIMARY KEY(property_id,channel)
);
CREATE TABLE inventory_keys (
 host_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 digest bytea UNIQUE NOT NULL, created date DEFAULT current_date
);
COMMIT;
