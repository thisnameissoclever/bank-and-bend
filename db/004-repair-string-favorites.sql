-- Repair favorites stored as the JSON strings "true" or "false", which the mobile app rejects.
-- An earlier favorite update encoded its value twice. Safe to run again: only string values are changed.
UPDATE personal_records SET payload=jsonb_set(payload::jsonb,'{favorite}',to_jsonb((payload::jsonb->>'favorite')='true'))::text WHERE jsonb_typeof(payload::jsonb->'favorite')='string';
