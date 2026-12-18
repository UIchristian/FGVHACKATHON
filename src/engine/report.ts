import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  ClimateAnalysisResult,
  EvidenceRecord,
  NativaProject,
  PortfolioSimulationResult,
  SpeciesRecord,
} from '@/types/nativa';
import { SP_BUYER_CANDIDATES, SPECIES_MARKET_INTEL } from '@/data/markets';
import { PUBLIC_POLICIES } from '@/data/policies';
import { BUYER_CLASS_META, formatBrl, formatNumber } from '@/lib/format';

/**
 * Generates a genuine 2-layer institutional Bioeconomic Technical Report PDF
 * (Executive Layer + full 31-section Technical Layer) reflecting the EXACT live simulation.
 */
export function exportBioeconomicPdf(
  project: NativaProject,
  climate: ClimateAnalysisResult,
  simulation: PortfolioSimulationResult,
  speciesById: Record<string, SpeciesRecord>,
  evidenceRecords: EvidenceRecord[]
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { property, simulationConfig } = project;
  const { financial, monteCarlo } = simulation;
  const brand = project.consultancyBranding;

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  let y = 18;

  const checkPage = (needed = 24) => {
    if (y + needed > 278) {
      doc.addPage();
      y = 18;
    }
  };

  const addSectionHeading = (num: string, title: string) => {
    checkPage(16);
    doc.setFillColor(245, 243, 235);
    doc.rect(margin, y - 4, pageWidth - margin * 2, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(18, 59, 48);
    doc.text(`${num}. ${title}`, margin + 2, y + 1);
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(36, 46, 43);
  };

  const addParagraph = (text: string) => {
    const lines = doc.splitTextToSize(text, pageWidth - margin * 2);
    checkPage(lines.length * 4.2 + 4);
    doc.text(lines, margin, y);
    y += lines.length * 4.2 + 2.5;
  };

  // =========================================================================
  // 1. CAPA PERSONALIZADA
  // =========================================================================
  doc.setFillColor(18, 59, 48);
  doc.rect(0, 0, pageWidth, 62, 'F');

  if (brand?.logoDataUrl) {
    try {
      const mimeMatch = brand.logoDataUrl.match(/^data:image\/(png|jpe?g|webp)/i);
      const rawFmt = mimeMatch?.[1]?.toUpperCase() ?? 'PNG';
      const pdfImgFormat = rawFmt === 'JPG' ? 'JPEG' : rawFmt;
      doc.addImage(brand.logoDataUrl, pdfImgFormat, pageWidth - 46, 12, 30, 30);
    } catch {
      // Ignore invalid or unsupported image formats gracefully (e.g. raw SVG without rasterization)
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('NATIVA', margin, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('ESTUDO DE VIABILIDADE BIOECONÔMICA DE RESTAURAÇÃO PRODUTIVA', margin, 30);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  const titleLines = doc.splitTextToSize(property.name, pageWidth - margin * 2 - 34);
  doc.text(titleLines, margin, 42);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${property.municipality} — ${property.state} | Bioma: ${property.biome.toUpperCase()} | Área analisada: ${property.restorationAreaHa} ha`,
    margin,
    55
  );

  y = 74;
  doc.setTextColor(36, 46, 43);
  doc.setFontSize(9);
  doc.text(`Consultoria / Organização: ${brand?.companyName || 'NATIVA — Plataforma de Inteligência Bioeconômica'}`, margin, y);
  y += 5;
  doc.text(`Responsável Técnico: ${brand?.technicalLead || 'A definir'} (${brand?.creaOrCrBio || 'Registro a informar'})`, margin, y);
  y += 5;
  doc.text(`Data de geração: ${new Date().toLocaleString('pt-BR')} | Cenário: ${simulationConfig.climateScenario.name}`, margin, y);
  y += 5;
  doc.text(`Modo: ${simulation.mode === 'saf_consorciado' ? 'SAF Consorciado' : 'Distribuição Territorial'} | Semente estocástica: ${simulationConfig.seed} (${monteCarlo.runs} trajetórias)`, margin, y);
  y += 10;

  // =========================================================================
  // CAMADA EXECUTIVA (Para Produtor e Tomador de Decisão)
  // =========================================================================
  doc.setFillColor(220, 233, 220);
  doc.rect(margin, y - 5, pageWidth - margin * 2, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(18, 59, 48);
  doc.text('CAMADA EXECUTIVA — SÍNTESE PRÁTICA PARA DECISÃO DE INVESTIMENTO', margin + 2, y + 1);
  y += 9;

  const selectedSpeciesText =
    Object.entries(simulation.weights)
      .sort((a, b) => b[1] - a[1])
      .map(([id, w]) => `${speciesById[id]?.popularName ?? id} (${Math.round(w * 100)}% / ${simulation.areaBySpeciesHa[id]} ha)`)
      .join('; ') || 'Nenhuma espécie elegível';

  const spIdsSelected = Object.keys(simulation.weights);
  const topBuyers = SP_BUYER_CANDIDATES.filter((b) => b.speciesIds.some((id) => spIdsSelected.includes(id)))
    .slice(0, 4)
    .map((b) => `${b.name} [${BUYER_CLASS_META[b.classification].label}]`)
    .join('; ');

  const plantingMonths = climate.calendar
    .filter((m) => m.plantingRecommended)
    .map((m) => m.label)
    .join(', ');

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Pergunta-Chave do Produtor', 'Recomendação Objetiva Baseada na Simulação']],
    body: [
      ['1. O que plantar?', selectedSpeciesText],
      ['2. Onde plantar?', `${property.municipality}/${property.state} (${property.latitude.toFixed(4)}, ${property.longitude.toFixed(4)}) — ${property.environment.floodRegime === 'terra_firme' ? 'Terra Firme' : 'Várzea/Inundação Periódica'}`],
      ['3. Quanto plantar?', `${simulation.effectiveAreaHa} ha de restauração produtiva (de ${property.totalAreaHa} ha totais)`],
      ['4. Quando plantar?', plantingMonths ? `Janelas recomendadas: ${plantingMonths}` : 'Validar início da estação chuvosa local'],
      ['5. Quanto investir?', `CAPEX inicial: ${formatBrl(financial.initialInvestmentBrl)} (Capital disponível: ${formatBrl(property.availableCapitalBrl)}) · Giro máx.: ${formatBrl(financial.workingCapitalNeededBrl)}`],
      ['6. Quando começar a receber?', financial.firstRevenueYear ? `Primeira receita comercial estimada no Ano ${financial.firstRevenueYear}` : 'Sem receita no horizonte simulado'],
      ['7. Quanto pode render?', `VPL determinístico: ${formatBrl(financial.npvBrl)} | TIR: ${financial.irrPct !== null ? `${financial.irrPct}% a.a.` : 'N/A'} | Mediana Monte Carlo (P50): ${formatBrl(monteCarlo.p50NpvBrl)}`],
      ['8. Quais os principais riscos?', `Frequência simulada de prejuízo: ${monteCarlo.simulatedLossFrequencyPct}% | VaR 95%: ${formatBrl(monteCarlo.var95Brl)} | Seca histórica: ${climate.yearsExceedingDryThreshold}/${climate.yearsAnalyzed} anos críticos`],
      ['9. Para quem vender (SP)?', topBuyers || 'Validar canais regionais e cooperativas (nenhuma parceria confirmada)'],
      ['10. Próximos passos', 'Completar análise laboratorial de solo pendente, validar mudas certificadas, confirmar enquadramento CAR/PRA e prospectar arranjo coletivo de escoamento.'],
    ],
    styles: { fontSize: 8.2, cellPadding: 2.2, textColor: [36, 46, 43] },
    headStyles: { fillColor: [18, 59, 48], textColor: [255, 255, 255] },
    columnStyles: { 0: { cellWidth: 46, fontStyle: 'bold' } },
  });

  // =========================================================================
  // CAMADA TÉCNICA (31 SEÇÕES ESTRUTURADAS — SEÇÃO 17)
  // =========================================================================
  doc.addPage();
  y = 18;
  doc.setFillColor(18, 59, 48);
  doc.rect(margin, y - 5, pageWidth - margin * 2, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('CAMADA TÉCNICA — AUDITORIA CIENTÍFICA, CLIMÁTICA, FINANCEIRA E MERCADO', margin + 2, y + 1);
  y += 10;

  addSectionHeading('2–3', 'Identificação do Projeto e Resumo Executivo');
  addParagraph(simulation.recommendationSummary);

  addSectionHeading('4–5', 'Caracterização Territorial e Diagnóstico Ambiental');
  addParagraph(
    `Município: ${property.municipality}/${property.state}. Coordenadas: ${property.latitude.toFixed(5)}, ${property.longitude.toFixed(5)}. ` +
      `Bioma: ${property.biome.toUpperCase()} (${property.phytophysiognomy}). Uso anterior: ${property.previousLandUse}. ` +
      `Categoria legal: ${property.legalCategory.toUpperCase()}. Declividade: ${property.environment.slopePct}%. Altitude: ${property.environment.altitudeM} m. ` +
      `Regime de inundação: ${property.environment.floodRegime}. Histórico de fogo: ${property.environment.fireHistory}. Disponibilidade hídrica: ${property.environment.waterAvailability}.`
  );

  const soilPendingFields: string[] = [];
  if (property.soil.ph == null) soilPendingFields.push('pH');
  if (property.soil.organicMatterPct == null) soilPendingFields.push('Matéria Orgânica');
  if (property.soil.ctcCmol == null) soilPendingFields.push('CTC');
  if (property.soil.phosphorusMgDm3 == null) soilPendingFields.push('Fósforo (P)');
  if (property.soil.potassiumMgDm3 == null) soilPendingFields.push('Potássio (K)');
  if (property.soil.aluminumCmol == null) soilPendingFields.push('Alumínio');

  addSectionHeading('6', 'Caracterização do Solo e Pendências de Validação');
  addParagraph(
    `Textura: ${property.soil.texture ?? 'Pendente'} | Drenagem: ${property.soil.drainage} | pH: ${property.soil.ph ?? 'PENDENTE'} | ` +
      `MO: ${property.soil.organicMatterPct != null ? `${property.soil.organicMatterPct}%` : 'PENDENTE'} | ` +
      `CTC: ${property.soil.ctcCmol ?? 'PENDENTE'} | V%: ${property.soil.baseSaturationPct ?? 'PENDENTE'}. ` +
      (soilPendingFields.length > 0
        ? `PENDÊNCIAS DE VALIDAÇÃO LABORATORIAL: ${soilPendingFields.join(', ')} (não estimados automaticamente).`
        : 'Parâmetros químicos básicos informados pelo responsável técnico.')
  );

  addSectionHeading('7–9', 'Histórico Climático, Riscos (Seca/Inundação/Fogo) e Projeções');
  addParagraph(`Fonte climática [${climate.sourceKind}]: ${climate.sourceName}. ${climate.plainLanguageSummary}`);
  addParagraph(
    `Indicadores (${climate.periodStart}–${climate.periodEnd}): Precipitação ${climate.annualPrecipMeanMm} mm/ano (CV ${(climate.annualPrecipCv * 100).toFixed(1)}%), ` +
      `ET₀ FAO-56 ${climate.annualEt0Mm} mm/ano, Déficit hídrico ${climate.annualWaterDeficitMm} mm/ano, SPI=${climate.spiLastYear}, SPEI=${climate.speiLastYear}. ` +
      `Mann-Kendall Precip: Z=${climate.mannKendallPrecip.Z} (p=${climate.mannKendallPrecip.pValue}, Sen=${climate.mannKendallPrecip.senSlopePerYear} mm/ano). ` +
      `Mann-Kendall Temp: Z=${climate.mannKendallTemp.Z} (p=${climate.mannKendallTemp.pValue}, Sen=${climate.mannKendallTemp.senSlopePerYear} °C/ano). ` +
      `Cenário aplicado: ${simulationConfig.climateScenario.name} (ΔT=+${simulationConfig.climateScenario.tempDeltaC} °C, ΔP=${simulationConfig.climateScenario.precipDeltaPct}%).`
  );
  addParagraph(`Nota científica: ${climate.disclaimer}`);

  addSectionHeading('10–15', 'Espécies Avaliadas, Descartadas, Portfólio Recomendado e Espaçamento');
  const biomeElig = simulation.eligibility.filter((e) => speciesById[e.speciesId]?.biome === property.biome);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Espécie', 'Status', 'Alocação', 'Espaçamento', 'VPL/ha', 'Grau', 'Justificativa / Alertas']],
    body: biomeElig.map((e) => {
      const sp = speciesById[e.speciesId];
      const w = simulation.weights[e.speciesId] ?? 0;
      return [
        `${e.popularName} (${e.scientificName})`,
        e.eligible ? 'Elegível' : 'Descartada',
        w > 0 ? `${Math.round(w * 100)}% (${simulation.areaBySpeciesHa[e.speciesId]} ha)` : '0%',
        sp?.production.spacingM ?? '—',
        formatBrl(e.expectedNpvPerHaBrl),
        `Grau ${e.evidenceGrade}`,
        e.reasons[0] ?? e.warnings[0] ?? 'Apta ao ambiente',
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 1.8 },
    headStyles: { fillColor: [69, 107, 79] },
  });
  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;
  y += 6;

  addSectionHeading('16–18', 'Calendário de Implantação, Curvas de Crescimento e Produtividade');
  addParagraph(
    `Janelas recomendadas de plantio: ${plantingMonths || 'Validar estação chuvosa'}. ` +
      `Meses de atenção hídrica: ${climate.calendar.filter((m) => m.waterAttention).map((m) => m.label).join(', ') || 'Baixa sazonalidade'}. ` +
      `Modelos de crescimento implementados: Gompertz, Chapman-Richards e Logístico (calibráveis via parcelas permanentes). ` +
      `Modo ${simulation.mode === 'saf_consorciado' ? 'SAF Consorciado aplica fator conservador de sombra/competição por estrato (não soma monoculturas)' : 'Distribuição Territorial aloca talhões independentes'}.`
  );

  addSectionHeading('19–20', 'Análise Financeira e Análise Estocástica de Risco (Monte Carlo)');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Indicador Financeiro / Risco', 'Valor', 'Indicador Estocástico (Monte Carlo)', 'Valor']],
    body: [
      ['Investimento Inicial (CAPEX Ano 0)', formatBrl(financial.initialInvestmentBrl), 'Trajetórias / Semente', `${monteCarlo.runs} / ${monteCarlo.seed}`],
      ['VPL Determinístico', formatBrl(financial.npvBrl), 'VPL Mediano (P50)', formatBrl(monteCarlo.p50NpvBrl)],
      ['TIR (% a.a.)', financial.irrPct !== null ? `${financial.irrPct}%` : 'N/A', 'Percentil P10 / P90', `${formatBrl(monteCarlo.p10NpvBrl, true)} / ${formatBrl(monteCarlo.p90NpvBrl, true)}`],
      ['Payback Simples / Descontado', `${financial.simplePaybackYears ?? '—'}a / ${financial.discountedPaybackYears ?? '—'}a`, 'VaR 95% (P5)', formatBrl(monteCarlo.var95Brl)],
      ['Capital de Giro Máximo', formatBrl(financial.workingCapitalNeededBrl), 'CVaR 95% (Cauda)', formatBrl(monteCarlo.cvar95Brl)],
      ['Preço Mínimo Equilíbrio', `R$ ${formatNumber(financial.minCommercialPricePerKgBrl, 2)}/kg`, 'Freq. Simulada de Prejuízo', `${monteCarlo.simulatedLossFrequencyPct}%`],
    ],
    styles: { fontSize: 7.8, cellPadding: 2 },
    headStyles: { fillColor: [18, 59, 48] },
  });
  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 32;
  y += 6;
  addParagraph(monteCarlo.interpretation);

  if (simulation.alternativesIfUnviable.length > 0) {
    addParagraph(
      'Alternativas estruturais testadas automaticamente (projeto inviável ou acima do orçamento): ' +
        simulation.alternativesIfUnviable
          .map((a) => `${a.strategy} → VPL ${formatBrl(a.projectedNpvBrl)} (${a.resolvesViability ? 'Viabiliza' : 'Insuficiente'})`)
          .join(' | ')
    );
  }

  addSectionHeading('21–24', 'Inteligência de Mercado, Derivados, Compradores SP e Logística');
  const derivText = spIdsSelected
    .map((id) => {
      const m = SPECIES_MARKET_INTEL[id];
      return `${speciesById[id]?.popularName}: ${m?.derivatives.map((d) => d.name).join(', ')}`;
    })
    .join(' | ');
  addParagraph(`Derivados mapeados: ${derivText || '—'}. Distância estimada até São Paulo: ${property.distanceSaoPauloKm} km.`);
  addParagraph(
    `Compradores potenciais em SP (classificação estrita — NENHUMA parceria confirmada sem documento): ${topBuyers || 'A prospecção comercial deve ser conduzida localmente.'}`
  );

  addSectionHeading('25–26', 'Políticas Públicas e Condicionantes Ambientais (Lei nº 12.651/2012)');
  addParagraph(
    `Enquadramento do imóvel: ${property.legalCategory.toUpperCase()}. ` +
      `Políticas públicas elegíveis para triagem (NÃO contabilizadas como receita garantida): ${PUBLIC_POLICIES.slice(0, 6).map((p) => p.name).join('; ')}. ` +
      'Diferenciar estritamente APP (uso altamente restrito) e Reserva Legal (manejo sustentável autorizado conforme PRA estadual).'
  );

  addSectionHeading('27–28', 'Plano de Manejo e Plano de Monitoramento Longitudinal');
  addParagraph(
    `Parcelas permanentes cadastradas neste projeto: ${project.monitoringPlots.length}. ` +
      'Recomenda-se acompanhamento trimestral no Ano 1 (sobrevivência, formigas, aceiros, coroamento) e semestral/anual a partir do Ano 2 (altura, DAP, floração, frutificação, produção, custos e receitas efetivas) para atualização anual do horizonte operacional e recalibração dos modelos.'
  );

  addSectionHeading('29–31', 'Limitações, Incertezas, Referências Científicas e Anexo Metodológico');
  addParagraph(`Limitações do método: ${simulation.methodLimitations}`);
  addParagraph(
    `Índice de confiabilidade das evidências do portfólio: ${simulation.evidenceConfidenceIndex}/100. ` +
      'Parâmetros marcados como Demonstrativos ou Hipotéticos devem ser substituídos por laudos e cotações locais antes da execução financeira.'
  );
  const refs = evidenceRecords
    .map((e) => `${e.authors} (${e.year}). ${e.title}. ${e.journal}${e.doi ? `. DOI: ${e.doi}` : ''} [${e.status.toUpperCase()}, Grau ${e.evidenceGrade}].`)
    .join(' | ');
  addParagraph(
    `Referências institucionais e evidências registradas: Embrapa Amazônia Oriental; Embrapa Cerrados; Embrapa Agroenergia; Flora e Funga do Brasil (JBRJ); CEPLAC; IBGE SIDRA (PAM/PEVS); CONAB PGPM-Bio; NASA POWER. ${refs}`
  );
  addParagraph(
    'Anexo Metodológico: VPL = -I₀ + Σ FC_t/(1+r)^t; Otimização Markowitz: max E[VPL] - λ·σ(VPL) com σ²_p = xᵀΣx; Efeito científico Δ% = ((T-C)/C)×100 e lnRR = ln(T/C); Meta-análise DerSimonian-Laird; ET₀ FAO-56 Penman-Monteith; Mann-Kendall e inclinação de Sen.'
  );

  const safeName = property.municipality.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`NATIVA-Relatorio-Bioeconomico-${safeName}.pdf`);
}

/**
 * Export full simulation dataset as structured CSV.
 */
export function exportSimulationCsv(
  project: NativaProject,
  simulation: PortfolioSimulationResult,
  speciesById: Record<string, SpeciesRecord>
): void {
  const lines: string[] = [];
  lines.push('SECAO,CAMPO,VALOR,UNIDADE_OU_NOTA');
  lines.push(`PROJETO,Nome,"${project.property.name}",`);
  lines.push(`PROJETO,Municipio_UF,"${project.property.municipality} - ${project.property.state}",`);
  lines.push(`PROJETO,Bioma,${project.property.biome},`);
  lines.push(`PROJETO,Area_Restauracao,${simulation.effectiveAreaHa},ha`);
  lines.push(`PROJETO,Capital_Disponivel,${project.property.availableCapitalBrl},BRL`);
  lines.push(`PROJETO,Cenario,"${project.simulationConfig.climateScenario.name}",`);
  lines.push(`FINANCEIRO,Investimento_Inicial,${simulation.financial.initialInvestmentBrl},BRL`);
  lines.push(`FINANCEIRO,VPL,${simulation.financial.npvBrl},BRL`);
  lines.push(`FINANCEIRO,TIR,${simulation.financial.irrPct ?? ''},% a.a.`);
  lines.push(`FINANCEIRO,Payback_Simples,${simulation.financial.simplePaybackYears ?? ''},anos`);
  lines.push(`FINANCEIRO,Capital_Giro_Max,${simulation.financial.workingCapitalNeededBrl},BRL`);
  lines.push(`MONTE_CARLO,Trajetorias,${simulation.monteCarlo.runs},seed=${simulation.monteCarlo.seed}`);
  lines.push(`MONTE_CARLO,P50_Mediana,${simulation.monteCarlo.p50NpvBrl},BRL`);
  lines.push(`MONTE_CARLO,VaR_95,${simulation.monteCarlo.var95Brl},BRL`);
  lines.push(`MONTE_CARLO,CVaR_95,${simulation.monteCarlo.cvar95Brl},BRL`);
  lines.push(`MONTE_CARLO,Freq_Prejuizo_Simulada,${simulation.monteCarlo.simulatedLossFrequencyPct},%`);

  lines.push('');
  lines.push('PORTFOLIO,ESPECIE,CIENTIFICO,PESO_PCT,AREA_HA');
  for (const [id, w] of Object.entries(simulation.weights)) {
    lines.push(
      `PORTFOLIO,"${speciesById[id]?.popularName ?? id}","${speciesById[id]?.scientificName ?? ''}",${(w * 100).toFixed(1)},${simulation.areaBySpeciesHa[id] ?? 0}`
    );
  }

  lines.push('');
  lines.push('ANO,CAPEX_BRL,OPEX_BRL,REPLANTIO_BRL,LOGISTICA_PROC_BRL,RECEITA_BRUTA_BRL,FLUXO_LIQUIDO_BRL,ACUMULADO_BRL,PRODUCAO_KG');
  for (const cf of simulation.financial.cashFlows) {
    lines.push(
      `${cf.year},${cf.capexBrl},${cf.opexBrl},${cf.replantingBrl},${cf.logisticsAndProcessingBrl},${cf.grossRevenueBrl},${cf.netCashFlowBrl},${cf.cumulativeCashFlowBrl},${cf.productionKg}`
    );
  }

  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `NATIVA-Simulacao-${project.property.municipality.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Export multi-sheet Excel (.xlsx) workbook with Summary, Allocation, Cash Flow, and Stress Tests.
 */
export function exportSimulationExcel(
  project: NativaProject,
  simulation: PortfolioSimulationResult,
  speciesById: Record<string, SpeciesRecord>
): void {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    { Indicador: 'Projeto', Valor: project.property.name },
    { Indicador: 'Município / UF', Valor: `${project.property.municipality} - ${project.property.state}` },
    { Indicador: 'Bioma', Valor: project.property.biome },
    { Indicador: 'Área Restaurada (ha)', Valor: simulation.effectiveAreaHa },
    { Indicador: 'Capital Disponível (R$)', Valor: project.property.availableCapitalBrl },
    { Indicador: 'Cenário Climático', Valor: project.simulationConfig.climateScenario.name },
    { Indicador: 'Investimento Inicial CAPEX (R$)', Valor: simulation.financial.initialInvestmentBrl },
    { Indicador: 'VPL Determinístico (R$)', Valor: simulation.financial.npvBrl },
    { Indicador: 'TIR (% a.a.)', Valor: simulation.financial.irrPct ?? 'N/A' },
    { Indicador: 'Payback Simples (anos)', Valor: simulation.financial.simplePaybackYears ?? 'Fora horizonte' },
    { Indicador: 'Capital de Giro Máximo (R$)', Valor: simulation.financial.workingCapitalNeededBrl },
    { Indicador: 'VPL Mediano Monte Carlo P50 (R$)', Valor: simulation.monteCarlo.p50NpvBrl },
    { Indicador: 'VaR 95% (R$)', Valor: simulation.monteCarlo.var95Brl },
    { Indicador: 'CVaR 95% (R$)', Valor: simulation.monteCarlo.cvar95Brl },
    { Indicador: 'Frequência Simulada de Prejuízo (%)', Valor: simulation.monteCarlo.simulatedLossFrequencyPct },
    { Indicador: 'Índice de Confiabilidade Evidências', Valor: `${simulation.evidenceConfidenceIndex}/100` },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Resumo Executivo');

  const portfolioRows = simulation.eligibility
    .filter((e) => speciesById[e.speciesId]?.biome === project.property.biome)
    .map((e) => ({
      Especie: e.popularName,
      NomeCientifico: e.scientificName,
      Elegivel: e.eligible ? 'Sim' : 'Não',
      AlocacaoPct: Number(((simulation.weights[e.speciesId] ?? 0) * 100).toFixed(1)),
      AreaHa: simulation.areaBySpeciesHa[e.speciesId] ?? 0,
      Aptidao: e.suitabilityScore,
      VPL_Ha_Est_BRL: e.expectedNpvPerHaBrl,
      GrauEvidencia: e.evidenceGrade,
      Justificativa: e.reasons[0] ?? e.warnings[0] ?? 'Apta',
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(portfolioRows), 'Portfolio Especies');

  const cashFlowRows = simulation.financial.cashFlows.map((cf) => ({
    Ano: cf.year,
    CAPEX_BRL: cf.capexBrl,
    OPEX_BRL: cf.opexBrl,
    Replantio_BRL: cf.replantingBrl,
    Logistica_Proc_BRL: cf.logisticsAndProcessingBrl,
    Custo_Oportunidade_BRL: cf.opportunityCostBrl,
    Receita_Bruta_BRL: cf.grossRevenueBrl,
    Impostos_BRL: cf.taxesBrl,
    Fluxo_Liquido_BRL: cf.netCashFlowBrl,
    Acumulado_BRL: cf.cumulativeCashFlowBrl,
    VPL_Acumulado_BRL: cf.cumulativeDiscountedBrl,
    Producao_kg: cf.productionKg,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cashFlowRows), 'Fluxo de Caixa');

  const stressRows = simulation.monteCarlo.stressTests.map((st) => ({
    Cenario: st.label,
    VPL_BRL: st.npvBrl,
    Delta_VPL_BRL: st.deltaNpvBrl,
    Risco_Prejuizo_Pct: st.lossFrequencyPct,
    CAPEX_BRL: st.capexBrl,
    Viavel: st.viable ? 'Sim' : 'Não',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stressRows), 'Testes de Estresse');

  const safeName = project.property.municipality.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `NATIVA-Estudo-Bioeconomico-${safeName}.xlsx`);
}
