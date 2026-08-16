-- Enable btree_gist extension for combining equality on UUID/text with tstzrange overlap
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Doctor exclusion constraint: no two overlapping blocking appointments for the same doctor
ALTER TABLE "appointments"
ADD CONSTRAINT "no_overlapping_doctor_appointments"
EXCLUDE USING gist (
  doctor_profile_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status IN ('SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'));

-- Patient exclusion constraint: no two overlapping blocking appointments for the same patient
ALTER TABLE "appointments"
ADD CONSTRAINT "no_overlapping_patient_appointments"
EXCLUDE USING gist (
  patient_profile_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status IN ('SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'));
