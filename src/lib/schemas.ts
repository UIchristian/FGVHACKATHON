import { z } from 'zod';

export const nativaProjectPayloadSchema = z
  .object({
    id: z.string().min(1, 'ID do projeto é obrigatório.'),
    organizationId: z.string().min(1).default('org-bioverum'),
    property: z
      .object({
        id: z.string().min(1),
        name: z.string().min(1, 'Nome da propriedade é obrigatório.').max(240),
        municipality: z.string().max(160),
        state: z.string().max(10),
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
        totalAreaHa: z.number().finite().min(0),
        restorationAreaHa: z.number().finite().min(0),
        availableCapitalBrl: z.number().finite().min(0),
        biome: z.enum(['amazonia', 'cerrado']),
      })
      .passthrough(),
    simulationConfig: z
      .object({
        mode: z.enum(['territorial', 'saf_consorciado']),
        horizonYears: z.number().int().min(1).max(60),
        discountRateReal: z.number().finite().min(0).max(1),
        riskAversionLambda: z.number().finite().min(0).max(10),
        monteCarloRuns: z.union([z.literal(1000), z.literal(5000), z.literal(10000)]),
      })
      .passthrough(),
  })
  .passthrough();

export const evidenceCreateSchema = z
  .object({
    id: z.string().min(1).optional(),
    speciesId: z.string().min(1, 'speciesId é obrigatório.'),
    title: z.string().min(2, 'Título do estudo é obrigatório.').max(400),
    authors: z.string().max(300).optional(),
    year: z.number().int().min(1900).max(2100).optional(),
    journal: z.string().max(300).optional(),
    doi: z.string().max(200).optional(),
    url: z.string().max(500).optional(),
    treatmentMean: z.number().finite(),
    controlMean: z.number().finite(),
    treatmentSd: z.number().finite().min(0).optional(),
    controlSd: z.number().finite().min(0).optional(),
    sampleSize: z.number().int().min(1).optional(),
    evidenceGrade: z.enum(['A', 'B', 'C', 'D']).optional(),
  })
  .passthrough();

export const evidencePatchSchema = z.object({
  id: z.string().min(1, 'ID da evidência é obrigatório.'),
  status: z.enum(['pendente', 'confirmado', 'rejeitado']),
  confirmedBy: z.string().min(1).max(160).optional(),
});
