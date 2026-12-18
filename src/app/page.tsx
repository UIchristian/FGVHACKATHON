import React from 'react';
import { listEvidence, listProjects } from '@/lib/storage';
import NativaWorkspace from '@/components/NativaWorkspace';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const projects = listProjects();
  const evidence = listEvidence();

  return <NativaWorkspace initialProjects={projects} initialEvidence={evidence} />;
}
