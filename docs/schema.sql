-- NATIVA — Esquema Relacional de Produção (PostgreSQL + PostGIS + Supabase RLS)
-- Projetado para isolamento multi-tenant por organização e rastreabilidade científica completa.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  cnpj TEXT,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE organization_members (
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'responsavel_tecnico', 'analista', 'leitor')),
  crea_crbio TEXT,
  PRIMARY KEY (organization_id, user_id)
);

CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  municipality TEXT NOT NULL,
  state CHAR(2) NOT NULL,
  biome TEXT NOT NULL CHECK (biome IN ('amazonia', 'cerrado')),
  legal_category TEXT NOT NULL CHECK (legal_category IN ('reserva_legal', 'app', 'uso_alternativo', 'misto')),
  total_area_ha NUMERIC(10, 2) NOT NULL CHECK (total_area_ha >= 0),
  restoration_area_ha NUMERIC(10, 2) NOT NULL CHECK (restoration_area_ha >= 0),
  available_capital_brl NUMERIC(14, 2) NOT NULL CHECK (available_capital_brl >= 0),
  centroid GEOGRAPHY(POINT, 4326),
  boundary GEOGRAPHY(POLYGON, 4326),
  property_payload JSONB NOT NULL,
  simulation_config JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE scientific_evidence (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  species_id TEXT NOT NULL,
  title TEXT NOT NULL,
  authors TEXT,
  publication_year INT,
  journal TEXT,
  doi TEXT,
  dependent_var TEXT NOT NULL,
  treatment_mean NUMERIC NOT NULL,
  control_mean NUMERIC NOT NULL,
  delta_pct NUMERIC NOT NULL,
  ln_rr NUMERIC,
  sample_size INT,
  plant_stage TEXT NOT NULL,
  evidence_grade CHAR(1) NOT NULL CHECK (evidence_grade IN ('A', 'B', 'C', 'D')),
  provenance TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmado', 'rejeitado')),
  confirmed_by TEXT,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE monitoring_plots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  species_id TEXT NOT NULL,
  location GEOGRAPHY(POINT, 4326),
  seedling_provenance TEXT,
  planting_date DATE NOT NULL,
  area_m2 NUMERIC(10, 2) NOT NULL,
  initial_plants INT NOT NULL,
  lgpd_research_consent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE monitoring_measurements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plot_id UUID NOT NULL REFERENCES monitoring_plots(id) ON DELETE CASCADE,
  measured_at DATE NOT NULL,
  frequency TEXT NOT NULL CHECK (frequency IN ('trimestral', 'semestral', 'anual')),
  age_months INT NOT NULL,
  height_m NUMERIC(6, 2),
  dbh_cm NUMERIC(6, 2),
  survival_rate_pct NUMERIC(5, 2),
  canopy_cover_pct NUMERIC(5, 2),
  harvested_kg NUMERIC(10, 2) DEFAULT 0,
  actual_cost_brl NUMERIC(12, 2) DEFAULT 0,
  actual_revenue_brl NUMERIC(12, 2) DEFAULT 0,
  notes TEXT
);

CREATE TABLE simulation_versions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  author TEXT NOT NULL,
  seed INT NOT NULL,
  npv_brl NUMERIC(14, 2) NOT NULL,
  capex_brl NUMERIC(14, 2) NOT NULL,
  loss_frequency_pct NUMERIC(5, 2) NOT NULL,
  weights JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Isolamento multi-tenant via Row Level Security (RLS)
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_plots ENABLE ROW LEVEL SECURITY;
ALTER TABLE scientific_evidence ENABLE ROW LEVEL SECURITY;
