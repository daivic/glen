BEGIN;
-- Never join these tables into the public rentals view.
CREATE TABLE investments (
 property_id uuid PRIMARY KEY REFERENCES properties ON DELETE CASCADE,
 price numeric(14,2) NOT NULL CHECK(price > 0),
 purchased date NOT NULL,
 financing text NOT NULL CHECK(financing IN ('unknown','cash','fixed')),
 principal numeric(14,2), rate numeric(7,4), months int, first_due date,
 CHECK(financing <> 'fixed' OR (principal IS NOT NULL AND principal>0 AND rate IS NOT NULL AND rate BETWEEN 0 AND 100 AND months IS NOT NULL AND months BETWEEN 1 AND 600 AND first_due IS NOT NULL AND first_due>=purchased))
);
CREATE TABLE valuations (
 property_id uuid REFERENCES investments ON DELETE CASCADE,
 valued date NOT NULL, amount numeric(14,2) NOT NULL CHECK(amount>0),
 PRIMARY KEY(property_id,valued)
);
COMMIT;
