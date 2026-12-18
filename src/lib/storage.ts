import fs from 'node:fs';
import path from 'node:path';
import type { EvidenceRecord, NativaProject } from '@/types/nativa';
import { DEMO_PROJECTS, INITIAL_EVIDENCE_RECORDS } from '@/data/demoProjects';

interface RuntimeDatabase {
  projects: NativaProject[];
  evidence: EvidenceRecord[];
  updatedAt: string;
}

const DB_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DB_DIR, 'runtime-db.json');

let memoryFallbackDb: RuntimeDatabase | null = null;

function createSeedDatabase(): RuntimeDatabase {
  return {
    projects: structuredClone(DEMO_PROJECTS),
    evidence: structuredClone(INITIAL_EVIDENCE_RECORDS),
    updatedAt: new Date().toISOString(),
  };
}

export function readDatabase(): RuntimeDatabase {
  try {
    if (!fs.existsSync(DB_PATH)) {
      if (memoryFallbackDb) return memoryFallbackDb;
      const seed = createSeedDatabase();
      writeDatabase(seed);
      return seed;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as RuntimeDatabase;
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
      if (memoryFallbackDb) return memoryFallbackDb;
      const seed = createSeedDatabase();
      writeDatabase(seed);
      return seed;
    }
    memoryFallbackDb = parsed;
    return parsed;
  } catch {
    if (!memoryFallbackDb) memoryFallbackDb = createSeedDatabase();
    return memoryFallbackDb;
  }
}

export function writeDatabase(db: RuntimeDatabase): void {
  db.updatedAt = new Date().toISOString();
  memoryFallbackDb = db;
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch {
    // Graceful fallback in read-only serverless environments
  }
}

export function listProjects(organizationId?: string): NativaProject[] {
  const db = readDatabase();
  if (!organizationId) return db.projects;
  return db.projects.filter((p) => p.organizationId === organizationId || p.isDemo);
}

export function getProjectById(id: string): NativaProject | undefined {
  const db = readDatabase();
  return db.projects.find((p) => p.id === id);
}

export function upsertProject(project: NativaProject): NativaProject {
  const db = readDatabase();
  const idx = db.projects.findIndex((p) => p.id === project.id);
  const updated: NativaProject = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    db.projects[idx] = updated;
  } else {
    db.projects.unshift(updated);
  }
  writeDatabase(db);
  return updated;
}

export function deleteProject(id: string): boolean {
  const db = readDatabase();
  const prevLen = db.projects.length;
  db.projects = db.projects.filter((p) => p.id !== id);
  if (db.projects.length === prevLen) return false;
  writeDatabase(db);
  return true;
}

export function listEvidence(): EvidenceRecord[] {
  return readDatabase().evidence;
}

export function upsertEvidence(record: EvidenceRecord): EvidenceRecord {
  const db = readDatabase();
  const idx = db.evidence.findIndex((e) => e.id === record.id);
  if (idx >= 0) {
    db.evidence[idx] = record;
  } else {
    db.evidence.unshift(record);
  }
  writeDatabase(db);
  return record;
}
