CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  name           VARCHAR(80)  NOT NULL,
  email          VARCHAR(160) NOT NULL UNIQUE,
  password_hash  TEXT         NOT NULL,
  role           VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  city           VARCHAR(80),
  neighborhood   VARCHAR(80),
  backup_setup   VARCHAR(20)  NOT NULL DEFAULT 'none'
                 CHECK (backup_setup IN ('inverter','solar','power_bank','generator','none')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  city          VARCHAR(80)  NOT NULL,
  area          VARCHAR(80)  NOT NULL,
  status        VARCHAR(20)  NOT NULL CHECK (status IN ('on','outage','low_voltage')),
  duration_min  INTEGER CHECK (duration_min IS NULL OR duration_min >= 0),
  notes         VARCHAR(500),
  verified      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reports_area_time ON reports (LOWER(area), created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_created ON reports (created_at DESC);

-- One confirmation per user per report (composite primary key enforces it)
CREATE TABLE IF NOT EXISTS confirmations (
  report_id  INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (report_id, user_id)
);

CREATE TABLE IF NOT EXISTS tips (
  id         SERIAL PRIMARY KEY,
  title      VARCHAR(140) NOT NULL,
  category   VARCHAR(30)  NOT NULL CHECK (category IN ('surge_protection','appliance_load','battery_care','fuel_saving','safety')),
  body       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tip_id     INTEGER NOT NULL REFERENCES tips(id)  ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, tip_id)
);

CREATE TABLE IF NOT EXISTS advisories (
  id         SERIAL PRIMARY KEY,
  author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  title      VARCHAR(140) NOT NULL,
  body       TEXT NOT NULL,
  severity   VARCHAR(10) NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warning','critical')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
