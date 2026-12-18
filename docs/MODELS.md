# Documentação dos Modelos Matemáticos, Dicionário de Dados e Integrações — NATIVA

## 1. Modelos Biológicos (`src/engine/biology.ts`)
- **Gompertz:** `Y(t) = A * exp(-B * exp(-k * t))`
- **Chapman-Richards:** `Y(t) = A * (1 - exp(-k * t))^m`
- **Logístico:** `Y(t) = K / (1 + exp(-r * (t - t0)))`
- **Avaliação de ajuste:** `RMSE = sqrt(SSE/n)`, `MAE = SAE/n`, `AIC = n*ln(MSE) + 2p`, `BIC = n*ln(MSE) + p*ln(n)`.
- **Sobrevivência não-paramétrica:** estimador produto-limite de **Kaplan-Meier** `S(t) = Π (1 - d_i / n_i)`.
- **Estrutura G × E × M:** filtra elegibilidade por bioma, regime de inundação (`terra_firme` vs `inundacao_periodica` vs `alagado_permanente`), precipitação mínima, estresse térmico, histórico de fogo e faixa de pH.

## 2. Síntese de Evidências Científicas (`src/engine/evidence.ts`)
- **Variação Percentual:** `Δ% = ((Tratamento - Controle) / |Controle|) × 100`
- **Razão de Resposta Logarítmica:** `lnRR = ln(Tratamento / Controle)` (calculada exclusivamente quando ambos > 0).
- **Meta-Análise de Efeitos Aleatórios (DerSimonian-Laird):** estima `Q` de Cochran, variância entre estudos `τ²`, heterogeneidade `I²`, média combinada e intervalo de confiança de 95%.
- **Governança:** registros entram sempre como `pendente` e somente modificam parâmetros do simulador após confirmação humana explícita (`confirmado`).

## 3. Climatologia (`src/engine/climate.ts`)
- **Evapotranspiração de Referência (FAO-56 Penman-Monteith):** utiliza `Tmin`, `Tmax`, `RH2M`, radiação solar (`ALLSKY_SFC_SW_DWN`), vento (`WS2M`) e altitude.
- **SPI e SPEI:** índices padronizados sobre séries anuais de precipitação e balanço hídrico (`P - ET0`).
- **Tendência Monotônica:** teste não-paramétrico de **Mann-Kendall** (`S`, `Z`, `p-value`) e **Inclinação de Sen** (mediana dos declives pareados).

## 4. Otimização de Portfólios Florestais (`src/engine/portfolio.ts`)
- **Variáveis de decisão:** `x_i ∈ [0, x_max]`, `Σ x_i = 1`, `CAPEX(x) ≤ Capital`, cardinalidade `≥ k_min`.
- **Variância do Portfólio:** `σ²_p = A² · (xᵀ Σ x)`, onde `Σ_ij = ρ_ij · σ_i · σ_j` preserva a exposição climática compartilhada entre espécies do mesmo bioma/guilda.
- **Função Utilidade (Equilíbrio):** `max E[VPL(x)] - λ · σ(VPL(x)) + termo_ecológico(Shannon, estratos, resiliência)`.
- **Modo SAF Consorciado:** aplica fator conservador de compatibilidade de estrato/sombreamento (`safShadeCompatibilityFactor`) em vez de somar produtividades de monoculturas.

## 5. Finanças e Monte Carlo (`src/engine/finance.ts`, `src/engine/montecarlo.ts`)
- **VPL:** `VPL = -I₀ + Σ_{t=1..T} FC_t / (1 + r)^t` com consistência real/nominal via equação de Fisher `(1 + r_nom) = (1 + r_real)(1 + π)`.
- **TIR:** bisseção protegida sobre o fluxo de caixa anual líquido.
- **Monte Carlo Correlacionado:** gerador determinístico **Mulberry32** (semente auditável), **Cholesky** (`L·Lᵀ = R`) para choques biológicos correlacionados entre espécies, processo **AR(1)** (`φ = 0,35`) para secas plurianuais e correlação negativa produtividade-preço. Calcula P5/P10/P50/P90/P95, **VaR 95%**, **CVaR 95%**, frequência simulada de prejuízo e máximo déficit acumulado de caixa.

## 6. Dicionário de Dados (Resumo)
- **Proveniência obrigatória (`DataProvenance`):** `observado`, `literatura`, `modelo`, `usuario`, `hipotetico`, `demonstrativo`.
- **Grau de Evidência (`EvidenceGrade`):** `A` (campo local validado), `B` (regional semelhante), `C` (experimental com limitações), `D` (hipótese/demonstrativo).
- **Classificação de Compradores SP (`BuyerClassification`):** `confirmado_documental`, `historico_identificado`, `afinidade_industrial`, `a_validar`.
