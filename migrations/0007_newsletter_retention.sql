ALTER TABLE subscriber ADD COLUMN deactivated_at INTEGER;

UPDATE subscriber
SET deactivated_at = COALESCE(
  (SELECT MAX(created_at) FROM consent_record WHERE subscriber_id = subscriber.id AND action = 'withdrawn'),
  unixepoch() * 1000
)
WHERE status IN ('unsubscribed', 'suppressed');

CREATE TABLE newsletter_retention (
  address_key TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('unsubscribed', 'suppressed')),
  requested_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  deactivated_at INTEGER NOT NULL,
  consent_version TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX newsletter_retention_expiry ON newsletter_retention(expires_at, address_key);
CREATE INDEX subscriber_retention_due ON subscriber(status, last_requested_at, id);
CREATE INDEX subscriber_deactivated ON subscriber(deactivated_at, id) WHERE deactivated_at IS NOT NULL;
CREATE INDEX email_event_message ON email_event(provider_message_id);
CREATE INDEX email_job_subscriber ON email_job(subscriber_id);

CREATE TRIGGER subscriber_remove_associated_email_events BEFORE DELETE ON subscriber
BEGIN
  DELETE FROM email_event WHERE provider_message_id IN (
    SELECT provider_message_id FROM email_job WHERE subscriber_id = OLD.id AND provider_message_id IS NOT NULL
  );
END;
