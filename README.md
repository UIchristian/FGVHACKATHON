# NATIVA — Plataforma de Inteligência Bioeconômica & Simulador de Portfólios Florestais

> **"Simule o futuro econômico de uma floresta antes de plantar a primeira muda."**

Aplicação web full-stack cientificamente fundamentada voltada a consultorias ambientais e empresas de restauração ecológica produtiva, silvicultura de espécies nativas e sistemas agroflorestais (SAFs) na **Amazônia** e no **Cerrado**, conectando plantios dispersos a beneficiadores e compradores em **São Paulo**.

---

## 1. Arquitetura e Stack Implementada

Como o ambiente local de desenvolvimento dispõe de **Node.js v24 + TypeScript** (sem Python instalado), toda a arquitetura foi adaptada sem comprometer nenhum modelo matemático ou funcionalidade central (conforme Seção 22):

- **Frontend & Backend Full-Stack:** Next.js 15 (App Router), React 19, TypeScript estrito, Tailwind CSS 4.
- **Motores Matemáticos, Biológicos, Climáticos e Estocásticos (`src/engine/`):**
  - `math.ts` — PRNG determinístico **Mulberry32**, Box-Muller, decomposição de **Cholesky**, variância de portfólio $x^T \Sigma x$ e diversidade de Shannon.
  - `biology.ts` — Curvas não lineares (**Gompertz**, **Chapman-Richards**, **Logístico**), métricas de ajuste (**RMSE, MAE, AIC, BIC**), sobrevivência **Kaplan-Meier** e modelo **Genótipo × Ambiente × Manejo (G×E×M)**.
  - `evidence.ts` — Cálculo de tamanho de efeito **$\Delta\%$** e **$\ln RR$**, **Meta-análise de efeitos aleatórios DerSimonian-Laird** ($Q, \tau^2, I^2$, IC 95%), parser **BibTeX / RIS**, construtor de links parametrizados para Google Scholar/SciELO/Embrapa/Flora do Brasil/GBIF/speciesLink (zero raspagem) e barreira de **confirmação humana** obrigatória.
  - `climate.ts` — Integração ao vivo com **NASA POWER** (com cache em memória e fallback regional offline claramente sinalizado), **FAO-56 Penman-Monteith** ($ET_0$), balanço hídrico, **SPI**, **SPEI**, teste **Mann-Kendall** + **inclinação de Sen** e calendário operacional de 12 meses.
  - `finance.ts` — Fluxo de caixa plurianual completo (CAPEX, OPEX, replantio, perdas pós-colheita, frete para SP, beneficiamento, tributos, consistência real/nominal via equação de Fisher, custo de oportunidade), **VPL, TIR, Payback simples e descontado, ROI, ponto de equilíbrio, preço mínimo, capital de giro**, **Analisador Automático de Alternativas para Projetos Inviáveis** e comparação legal de uso do solo (Lei nº 12.651/2012).
  - `montecarlo.ts` — Simulação estocástica correlacionada (1.000 / 5.000 / 10.000 trajetórias com semente reproduzível), decomposição de Cholesky preservando exposição climática compartilhada entre espécies, persistência temporal AR(1) de secas, correlação produtividade–preço, **VaR 95%, CVaR 95%, P5/P10/P50/P90/P95**, **Análise Tornado** e **9 Testes de Estresse**.
  - `portfolio.ts` — **Otimizador Multiobjetivo de Portfólios Florestais (Markowitz adaptado)** com **Modo 1 (Distribuição Territorial)** vs **Modo 2 (SAF Consorciado com ajuste de estrato/sombreamento — nunca soma monoculturas)**, 8 objetivos de otimização, **Fronteira Eficiente** e tratamento rigoroso de casos extremos.
  - `report.ts` — Gerador de **Relatório Técnico Bioeconômico em PDF** (Camada Executiva + Camada Técnica com 31 seções e logotipo da consultoria), **Excel (.xlsx)** multi-aba e **CSV**.
- **Visualização & Geoprocessamento:** Recharts + Leaflet (seleção de coordenadas, desenho de polígono, importação KML/GeoJSON, anel de exposição ambiental e parcelas permanentes).
- **Persistência & Offline:** Armazenamento atômico em servidor (`data/runtime-db.json`) via APIs REST (`/api/projects`, `/api/evidence`) + sincronização local offline (`localStorage`) + esquema relacional pronto para produção em PostgreSQL/PostGIS/Supabase (`docs/schema.sql`).

---

## 2. Funcionalidades Implementadas (P0 + P1)

- [x] **Módulo 1 — Diagnóstico Territorial:** cadastro completo, mapa interativo Leaflet, desenho de polígono, importação GeoJSON/KML, caracterização edáfica com pendências explícitas, caracterização ambiental/hidrológica e upload fotográfico com trava ética/científica contra inferência química por imagem.
- [x] **Módulo 2 — Inteligência Biológica & Biblioteca Científica:** 10 espécies nativas (Açaí, Cacau, Cupuaçu, Andiroba, Castanha-do-brasil, Baru, Pequi, Macaúba, Mangaba, Cagaita) com proveniência e grau de evidência A–D, curvas Gompertz/Chapman-Richards/Logístico, busca ao vivo OpenAlex + Crossref DOI, links parametrizados Google Scholar/Embrapa/SciELO/GBIF, importação BibTeX/RIS, Δ%/lnRR, meta-análise DerSimonian-Laird e aprovação humana.
- [x] **Módulo 3 — Inteligência Climática:** consulta ao vivo NASA POWER (30+ anos) com fallback transparente, FAO-56 $ET_0$, balanço hídrico, SPI/SPEI, Mann-Kendall/Sen, cenários de estresse (+1/+2/+3 °C, seca, cheia) e calendário operacional Jan–Dez.
- [x] **Módulo 4 — Inteligência de Mercado SP & Políticas Públicas:** derivados por espécie, séries produtor vs atacado SP vs varejo, compradores SP classificados em 4 níveis de verificação, simulador de comercialização coletiva, triagem jurídica (Lei nº 12.651/2012 APP vs RL, Pronaf Floresta/Bioeconomia, RenovAgro, Fundo Clima/Amazônia, Floresta Viva, PSA, PAA/PNAE/PGPM-Bio), calculadora de ROI da consultoria e matriz competitiva.
- [x] **Módulo 5 — Simulador de Portfólios Florestais:** Markowitz adaptado, Fronteira Eficiente interativa, Monte Carlo correlacionado (1k/5k/10k), Tornado, matriz de correlação climática, 9 testes de estresse, botão **"Simular uma crise climática"** e analisador automático de alternativas para inviabilidade.
- [x] **Módulo 6 — Relatório Técnico Bioeconômico:** exportação em PDF (2 camadas, 31 seções, marca da consultoria), Excel (.xlsx) e CSV sincronizados ao vivo.
- [x] **Módulo 7 — Monitoramento & Governança:** cadastro de parcelas permanentes, medições periódicas, erro Previsto vs Observado (RMSE/MAE/AIC/BIC), curva Kaplan-Meier, consentimento LGPD opt-in (desligado por padrão), versões salvas e trilha de auditoria.
- [x] **2 Projetos Demonstrativos Completos:** Amazônia (Abaetetuba, PA — 10 ha, R$ 110.000, alternância Terra Firme ↔ Várzea) e Cerrado (Distrito Federal — 10 ha, cenários de seca/preço/capital).

---

## 3. Dependências Externas, Limitações Científicas e Plano de Evolução (P2)

### Integrações que dependem de rede ou credenciais futuras
- **NASA POWER, OpenAlex e Crossref:** integradas via API pública sem chave; em ambientes sem rede, a plataforma opera em modo offline informando explicitamente a indisponibilidade.
- **INMET, INPE Programa Queimadas, MapBiomas, ANA HidroWeb, IBGE SIDRA, Comex Stat, SoilGrids, CMIP6:** estrutura de dados preparada; requerem conectores/tokens institucionais dedicados em produção.
- **PostgreSQL + PostGIS / Supabase Auth:** schema completo em [`docs/schema.sql`](docs/schema.sql) para implantação em nuvem com RLS.

### Limitações Científicas Declaradas
- Parâmetros marcados como **Demonstrativo** ou **Hipotético** (Grau D) servem para parametrização inicial e devem ser substituídos por laudos de solo, cotações regionais e dados de parcelas permanentes locais.
- A frequência simulada de prejuízo no Monte Carlo é condicional às premissas e matriz de covariância adotadas — não equivale a probabilidade preditiva validada em campo.
- Focos de calor municipais não equivalem à probabilidade de incêndio na propriedade, e precipitação elevada não equivale a inundação efetiva.

### Plano de Evolução (P2)
1. Modelos hierárquicos bayesianos (efeitos aleatórios de propriedade, ano, região e procedência genética) alimentados pela base longitudinal de parcelas permanentes.
2. Integração automatizada com CAR/SICAR, MapBiomas Alerta e séries CEAGESP/CONAB via pipelines agendados.
3. Modelos dinâmicos de competição interespecífica e radiação fotossinteticamente ativa em SAFs multi-estrato.
4. API B2B para instituições financeiras, seguradoras rurais e fundos de impacto.

---

## 4. Como Executar e Testar Localmente

```bash
# 1. Instalar dependências
npm install

# 2. Executar testes automatizados (critérios de aceitação + casos extremos)
npm test

# 3. Verificar tipagem TypeScript
npm run typecheck

# 4. Rodar em desenvolvimento
npm run dev

# 5. Build de produção
npm run build
npm start
```
