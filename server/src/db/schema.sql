-- ═══════════════════════════════════════════════════════════════
--  LIVRICI — Schéma PostgreSQL
-- ═══════════════════════════════════════════════════════════════

-- Extension pour générer des UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Utilisateurs (auth réelle, mots de passe hashés) ───────────
CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role            TEXT NOT NULL CHECK (role IN ('admin','client','restaurant','driver')),
  name            TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  restaurant_id   UUID,                       -- lien pour les comptes restaurateur
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Restaurants ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS restaurants (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                TEXT NOT NULL UNIQUE,
  name                TEXT NOT NULL,
  subtitle            TEXT DEFAULT '',
  categories_text     TEXT DEFAULT '',
  address             TEXT DEFAULT 'Vannes',
  phone               TEXT DEFAULT '',
  email               TEXT DEFAULT '',
  legal_name          TEXT DEFAULT '',
  siret               TEXT DEFAULT '',
  manager_name        TEXT DEFAULT '',
  onboarding_completed_at TIMESTAMPTZ,
  terms_accepted_at   TIMESTAMPTZ,
  hygiene_certified_at TIMESTAMPTZ,
  legal_version       TEXT,
  eta                 TEXT DEFAULT '10–30 min',
  min_order           NUMERIC(10,2) DEFAULT 0,
  delivery_fee        NUMERIC(10,2) DEFAULT 2.5,
  rating              NUMERIC(3,1) DEFAULT 5,
  active              BOOLEAN DEFAULT true,
  coming_soon         BOOLEAN DEFAULT false,
  coming_soon_date    TEXT DEFAULT '',
  coming_soon_note    TEXT DEFAULT '',
  cover_url           TEXT DEFAULT '',
  cover_media_type    TEXT DEFAULT '',
  cover_mobile_url    TEXT DEFAULT '',
  cover_mobile_media_type TEXT DEFAULT '',
  home_cover_url      TEXT DEFAULT '',
  home_cover_mobile_url TEXT DEFAULT '',
  logo_url            TEXT DEFAULT '',
  menu                JSONB NOT NULL DEFAULT '[]',
  schedule            JSONB NOT NULL DEFAULT '{}',
  notes               TEXT DEFAULT '',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Médias responsive : les anciennes couvertures deviennent la version PC.
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS cover_media_type TEXT DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS cover_mobile_url TEXT DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS cover_mobile_media_type TEXT DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS home_cover_mobile_url TEXT DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS legal_name TEXT DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS siret TEXT DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS manager_name TEXT DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS hygiene_certified_at TIMESTAMPTZ;
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS legal_version TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_restaurants_siret_unique
  ON restaurants(siret) WHERE siret <> '';

-- Invitations créées par l'admin : jeton aléatoire, à usage unique et jamais
-- stocké en clair. Une nouvelle invitation révoque les précédentes.
CREATE TABLE IF NOT EXISTS restaurant_onboarding_invites (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL UNIQUE,
  expires_at    TIMESTAMPTZ NOT NULL,
  used_at       TIMESTAMPTZ,
  revoked_at    TIMESTAMPTZ,
  created_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_restaurant_invites_active
  ON restaurant_onboarding_invites(restaurant_id, expires_at)
  WHERE used_at IS NULL AND revoked_at IS NULL;

-- ── Commandes ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            TEXT NOT NULL UNIQUE,
  restaurant_id   UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  restaurant_name TEXT NOT NULL,
  customer_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  customer_name   TEXT NOT NULL,
  phone           TEXT DEFAULT '',
  address         TEXT DEFAULT '',
  note            TEXT DEFAULT '',
  restaurant_note TEXT DEFAULT '',
  courier_note    TEXT DEFAULT '',
  mode            TEXT NOT NULL DEFAULT 'delivery',
  items           JSONB NOT NULL DEFAULT '[]',
  subtotal        NUMERIC(10,2) NOT NULL DEFAULT 0,
  delivery        NUMERIC(10,2) NOT NULL DEFAULT 0,
  courier_fee     NUMERIC(10,2) NOT NULL DEFAULT 0,
  courier_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  promo_code      TEXT,
  promo_discount  NUMERIC(10,2) DEFAULT 0,
  total           NUMERIC(10,2) NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'Nouvelle',
  messages        JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant ON orders(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
ALTER TABLE IF EXISTS orders ADD COLUMN IF NOT EXISTS courier_id UUID REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_orders_courier ON orders(courier_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- ── Avis clients ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        UUID REFERENCES orders(id) ON DELETE SET NULL,
  restaurant_id   UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  restaurant_name TEXT NOT NULL,
  customer_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  customer_name   TEXT NOT NULL,
  rating          INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text            TEXT DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reviews_restaurant ON reviews(restaurant_id);

-- ── Codes promo ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS promo_codes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL UNIQUE,
  type        TEXT NOT NULL CHECK (type IN ('percent','fixed')),
  value       NUMERIC(10,2) NOT NULL,
  max_uses    INT DEFAULT 0,
  used_count  INT DEFAULT 0,
  expires_at  DATE,
  active      BOOLEAN DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Candidatures ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS restaurant_applications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  email       TEXT DEFAULT '',
  phone       TEXT DEFAULT '',
  message     TEXT DEFAULT '',
  status      TEXT DEFAULT 'Nouvelle',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courier_applications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  email       TEXT DEFAULT '',
  phone       TEXT DEFAULT '',
  vehicle     TEXT DEFAULT '',
  status      TEXT DEFAULT 'Nouvelle',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Tokens de réinitialisation de mot de passe ────────────────
CREATE TABLE IF NOT EXISTS password_resets (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  used        BOOLEAN DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resets_token ON password_resets(token_hash);

-- ── Paramètres plateforme (ligne unique) ───────────────────────
CREATE TABLE IF NOT EXISTS settings (
  id              INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  city            TEXT DEFAULT 'Vannes',
  default_address TEXT DEFAULT '2 Place Gambetta, Vannes',
  delivery_fee    NUMERIC(10,2) DEFAULT 2.5,
  platform_open   BOOLEAN DEFAULT true,
  maintenance_mode BOOLEAN DEFAULT false,
  maintenance_title TEXT DEFAULT 'Livrici est momentanément indisponible',
  maintenance_message TEXT DEFAULT 'Suite à un problème technique, notre service est temporairement indisponible. Notre équipe travaille activement pour rétablir la situation au plus vite.',
  hero_media_url  TEXT DEFAULT '',
  hero_media_type TEXT DEFAULT '',
  hero_mobile_media_url  TEXT DEFAULT '',
  hero_mobile_media_type TEXT DEFAULT ''
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
-- Migration : ajoute les colonnes si elles n'existent pas encore (idempotent)
ALTER TABLE settings ADD COLUMN IF NOT EXISTS hero_media_url  TEXT DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS hero_media_type TEXT DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS hero_mobile_media_url  TEXT DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS hero_mobile_media_type TEXT DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS maintenance_mode BOOLEAN DEFAULT false;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS maintenance_title TEXT DEFAULT 'Livrici est momentanément indisponible';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS maintenance_message TEXT DEFAULT 'Suite à un problème technique, notre service est temporairement indisponible. Notre équipe travaille activement pour rétablir la situation au plus vite.';

-- ══════════════════════════════════════════════════════════════════
--  Migrations additionnelles (idempotentes) — fonctionnalités client
-- ══════════════════════════════════════════════════════════════════
-- Commandes : pourboire, programmation, méthode de paiement, payé
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tip            NUMERIC(10,2) DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS scheduled_for  TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'cash';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid           BOOLEAN DEFAULT false;

-- Utilisateurs : adresses enregistrées + restaurants favoris
ALTER TABLE users ADD COLUMN IF NOT EXISTS saved_addresses JSONB DEFAULT '[]'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS favorites       JSONB DEFAULT '[]'::jsonb;

-- Position du livreur en temps réel (suivi carte côté client)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_lat NUMERIC(9,6);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_lng NUMERIC(9,6);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_location_at TIMESTAMPTZ;

-- Codes promo rattachables à un restaurant (NULL = valable partout)
ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE;

-- Vérification du paiement en ligne : on stocke l'intention Stripe et on
-- interdit qu'une même intention serve à deux commandes (anti-rejeu)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_intent_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_payment_intent
  ON orders(payment_intent_id) WHERE payment_intent_id IS NOT NULL;

-- Index de performance (listes par rôle et stats)
CREATE INDEX IF NOT EXISTS idx_orders_restaurant  ON orders(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_orders_courier     ON orders(courier_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer    ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at  ON orders(created_at);

-- Remboursement automatique des commandes payées en ligne puis annulées
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refunded BOOLEAN DEFAULT false;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_error TEXT;
-- Temps de préparation annoncé par le restaurant à l'acceptation
ALTER TABLE orders ADD COLUMN IF NOT EXISTS ready_at TIMESTAMPTZ;
-- Code promo limité à une utilisation par client
ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS once_per_client BOOLEAN DEFAULT false;
-- Abonnements aux notifications push (PWA)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         SERIAL PRIMARY KEY,
  user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_push_role ON push_subscriptions(role);

-- Commandes de test créées par l'admin (exclues des statistiques et du CA)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_test BOOLEAN DEFAULT false;

-- Candidatures complètes : SIRET, coordonnées pro, consentement horodaté
ALTER TABLE restaurant_applications ADD COLUMN IF NOT EXISTS siret             TEXT DEFAULT '';
ALTER TABLE restaurant_applications ADD COLUMN IF NOT EXISTS manager_name      TEXT DEFAULT '';
ALTER TABLE restaurant_applications ADD COLUMN IF NOT EXISTS address           TEXT DEFAULT '';
ALTER TABLE restaurant_applications ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
ALTER TABLE courier_applications    ADD COLUMN IF NOT EXISTS siret             TEXT DEFAULT '';
ALTER TABLE courier_applications    ADD COLUMN IF NOT EXISTS city              TEXT DEFAULT '';
ALTER TABLE courier_applications    ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;

-- Certification hygiène du restaurateur (horodatée — valeur probatoire)
ALTER TABLE restaurant_applications ADD COLUMN IF NOT EXISTS hygiene_certified_at TIMESTAMPTZ;

-- Réponse publique du restaurateur sous un avis client
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS reply    TEXT DEFAULT '';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS reply_at TIMESTAMPTZ;

-- ══════════ Vague « tout ce qui manque » ══════════
-- Modèle économique configurable (0 par défaut = comportement inchangé)
ALTER TABLE settings ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) DEFAULT 0;   -- % du sous-total, à la charge du resto
ALTER TABLE settings ADD COLUMN IF NOT EXISTS service_fee     NUMERIC(10,2) DEFAULT 0;  -- frais de service client (€)
ALTER TABLE settings ADD COLUMN IF NOT EXISTS delivery_cities JSONB DEFAULT '["Vannes","Séné"]'::jsonb; -- zone de livraison

-- Répartition et preuve de livraison par commande
ALTER TABLE orders ADD COLUMN IF NOT EXISTS service_fee   NUMERIC(10,2) DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission    NUMERIC(10,2) DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2);
-- Les anciennes commandes conservent un taux reconstitué depuis leur montant
-- de commission. Les nouvelles figent directement le taux utilisé à la création.
UPDATE orders
   SET commission_rate = CASE
     WHEN subtotal > 0 THEN LEAST(50, GREATEST(0, ROUND((commission / subtotal) * 100, 2)))
     ELSE 0
   END
 WHERE commission_rate IS NULL;
ALTER TABLE orders ALTER COLUMN commission_rate SET DEFAULT 20;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_code TEXT;

-- Blocage de comptes par l'admin
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked BOOLEAN DEFAULT false;
-- Invalide immédiatement les anciens JWT après changement/réinitialisation du mot de passe.
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS legal_version TEXT;
-- Connexion Google Identity Services. Les comptes créés avec Google reçoivent
-- un hash aléatoire inutilisable et n'activent le mot de passe que si le client
-- en définit ensuite un depuis son espace personnel.
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_linked_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_login_enabled BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub
  ON users(google_sub) WHERE google_sub IS NOT NULL;
ALTER TABLE restaurant_applications ADD COLUMN IF NOT EXISTS legal_version TEXT;
ALTER TABLE courier_applications ADD COLUMN IF NOT EXISTS legal_version TEXT;

-- Intention Stripe créée avant la commande : permet de rembourser automatiquement
-- un paiement abandonné (onglet fermé, réseau coupé, validation de commande refusée).
CREATE TABLE IF NOT EXISTS payment_checkouts (
  payment_intent_id   TEXT PRIMARY KEY,
  checkout_token_hash TEXT NOT NULL,
  user_id             UUID REFERENCES users(id) ON DELETE SET NULL,
  restaurant_id       UUID NOT NULL REFERENCES restaurants(id),
  amount_cents        INT NOT NULL CHECK (amount_cents >= 0),
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','consumed','refunded','cancelled')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_checkouts_pending ON payment_checkouts(created_at) WHERE status = 'pending';

-- Suppression logique : les anciennes commandes/factures restent conservées.
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Jeton secret séparé du code de commande pour les liens de suivi partageables.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_token_hash TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS share_tracking_token_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_orders_tracking_token ON orders(tracking_token_hash);

-- Note du livreur sur l'avis
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS courier_id     UUID;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS courier_rating INT CHECK (courier_rating BETWEEN 1 AND 5);
DELETE FROM reviews older
 USING reviews newer
 WHERE older.order_id = newer.order_id
   AND older.customer_id = newer.customer_id
   AND older.order_id IS NOT NULL
   AND older.customer_id IS NOT NULL
   AND (older.created_at < newer.created_at OR (older.created_at = newer.created_at AND older.id::text < newer.id::text));
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_one_per_order_customer
  ON reviews(order_id, customer_id)
  WHERE order_id IS NOT NULL AND customer_id IS NOT NULL;

-- Signalements (« Signaler un problème »)
CREATE TABLE IF NOT EXISTS reports (
  id          SERIAL PRIMARY KEY,
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  user_name   TEXT DEFAULT '',
  role        TEXT DEFAULT 'client',
  order_code  TEXT DEFAULT '',
  category    TEXT NOT NULL,
  message     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Nouveau',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);

-- ══════════ Virements automatiques (Stripe Connect) ══════════
-- Chaque restaurateur / livreur relie un compte Stripe Express (identité + IBAN)
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_account_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS payouts_enabled   BOOLEAN DEFAULT false;
-- Traçabilité des virements par commande (idempotent : un virement = un id)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS resto_transfer_id  TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_transfer_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS transfer_last_attempt_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS transfer_error TEXT;
-- Commission par défaut à 20 % pour les NOUVELLES installations
ALTER TABLE settings ALTER COLUMN commission_rate SET DEFAULT 20;

-- Commission PAR RESTAURANT (défaut 20 % — appliqué aussi aux restos existants)
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) DEFAULT 20;
UPDATE restaurants SET commission_rate = 20 WHERE commission_rate IS NULL;

-- ══════════ Suivi opérationnel complet des livraisons ══════════
-- Présence réelle des livreurs : le heartbeat évite qu'un ancien onglet
-- « disponible » permette encore à un client de payer.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super_driver      BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_online       BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_last_seen_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_last_lat     NUMERIC(9,6);
ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_last_lng     NUMERIC(9,6);

-- Activité de compte minimale : horodatages uniquement (pas d'historique de navigation / IP).
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at    TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_users_last_activity_at ON users(last_activity_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_users_driver_presence
  ON users(driver_online, driver_last_seen_at) WHERE role = 'driver' AND blocked = false;

-- Attribution livreur avant acceptation du restaurant, pause, arrivée GPS et
-- preuve de dépôt privée. Le bonus super-livreur est financé par Livrici et ne
-- modifie jamais le total payé par le client.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS super_driver_bonus       NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paused_from_status       TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS pause_reason             TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paused_at                TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS arrived_at               TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS arrival_lat              NUMERIC(9,6);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS arrival_lng              NUMERIC(9,6);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_proof_filename  TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_proof_mime      TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_proof_created_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_via            TEXT;

-- Le binaire est séparé de orders : les listes restent légères et la photo
-- survit aux redémarrages Railway grâce à PostgreSQL, sans volume disque.
CREATE TABLE IF NOT EXISTS order_delivery_proofs (
  order_id   UUID PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  mime_type  TEXT NOT NULL,
  image_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Journal immuable des décisions importantes, visible par l'administration et
-- par les participants de la commande.
CREATE TABLE IF NOT EXISTS order_events (
  id            BIGSERIAL PRIMARY KEY,
  order_id      UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role    TEXT NOT NULL DEFAULT 'system',
  event_type    TEXT NOT NULL,
  from_status   TEXT,
  to_status     TEXT,
  message       TEXT DEFAULT '',
  data          JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at);

-- ══════════ Préparation sortie officielle — traçabilité contractuelle ══════════
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_email TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS restaurant_note TEXT DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_note TEXT DEFAULT '';
UPDATE orders SET restaurant_note = note WHERE COALESCE(restaurant_note, '') = '' AND COALESCE(note, '') <> '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_version TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmation_email_sent_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmation_email_error TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS stripe_dispute_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS stripe_dispute_status TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS stripe_dispute_reason TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS stripe_dispute_amount INT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS financial_hold BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_orders_customer_email ON orders(customer_email) WHERE customer_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_financial_hold ON orders(financial_hold) WHERE financial_hold = true;

ALTER TABLE payment_checkouts ADD COLUMN IF NOT EXISTS stripe_status TEXT;
ALTER TABLE payment_checkouts ADD COLUMN IF NOT EXISTS stripe_last_event_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  event_id      TEXT PRIMARY KEY,
  event_type    TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','processed','failed')),
  attempts      INT NOT NULL DEFAULT 1,
  connected_account_id TEXT,
  last_error    TEXT,
  received_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_status ON stripe_webhook_events(status, received_at);

CREATE TABLE IF NOT EXISTS email_outbox (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        UUID REFERENCES orders(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL,
  to_email        TEXT NOT NULL,
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','failed','dead')),
  attempts        INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at         TIMESTAMPTZ,
  processing_started_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_email_outbox_due ON email_outbox(status, next_attempt_at)
  WHERE status IN ('pending','failed');

ALTER TABLE email_outbox ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMPTZ;

-- ══════════ Sécurité compte et demandes Google Play ══════════
CREATE TABLE IF NOT EXISTS email_change_requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  new_email   TEXT NOT NULL,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_email_change_requests_user ON email_change_requests(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_login_challenges (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  attempts    INT NOT NULL DEFAULT 0,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_login_challenges_user ON admin_login_challenges(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS account_deletion_requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT NOT NULL,
  name        TEXT DEFAULT '',
  requested_role TEXT DEFAULT 'unknown',
  details     TEXT DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'Nouveau',
  ip_hash     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_account_deletion_requests_status ON account_deletion_requests(status, created_at);

-- Reversals Stripe Connect : évite qu'un remboursement ou un litige laisse
-- des fonds déjà transférés au restaurateur ou au livreur.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS resto_transfer_reversal_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_transfer_reversal_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS transfers_reversed_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS transfer_reversal_reason TEXT;


-- ── Rétractation en ligne (lorsqu'un droit légal de rétractation s'applique) ──
CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id              UUID REFERENCES orders(id) ON DELETE SET NULL,
  order_code            TEXT NOT NULL,
  email                 TEXT NOT NULL,
  statement             TEXT DEFAULT '',
  status                TEXT NOT NULL DEFAULT 'Nouveau',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledgement_sent_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_created_at ON withdrawal_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_order_code ON withdrawal_requests(order_code);
