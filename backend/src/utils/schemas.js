const { z } = require('zod');

const medicineItemSchema = z.object({
  name: z.string().min(1).max(80),
  quantity: z.number().min(0).max(1000).nullable().default(null),
  given: z.boolean().default(true)
});

const bpSchema = z.object({
  systolic: z.number().min(20).max(400).nullable().default(null),
  diastolic: z.number().min(10).max(300).nullable().default(null),
  status: z.enum(['normal', 'high', 'low', 'critical']).nullable().default(null)
});

const extractedVisitItemSchema = z.object({
  patientName: z.string().max(120).nullable().default(null),
  patientNameVariant: z.string().max(120).nullable().default(null),
  patientTypeHint: z.enum(['pregnant', 'newborn', 'postnatal']).nullable().default(null),
  villageHint: z.string().max(100).nullable().default(null),
  husbandOrFatherHint: z.string().max(120).nullable().default(null),
  visitType: z.enum(['ANC', 'PNC', 'HBNC', 'HBYC']).nullable().default(null),
  visitNumber: z.number().int().min(1).max(60).nullable().default(null),
  bp: bpSchema.default({ systolic: null, diastolic: null, status: null }),
  weightKg: z.number().min(0.2).max(300).nullable().default(null),
  hemoglobin: z.number().min(0.5).max(100).nullable().default(null),
  temperatureC: z.number().min(20).max(150).nullable().default(null),
  babyWeightKg: z.number().min(0.2).max(50).nullable().default(null),
  medicines: z.array(medicineItemSchema).default([]),
  dangerSigns: z.array(z.string().max(120)).default([]),
  dangerSignsChecked: z.boolean().default(false),
  breastfeedingStatus: z.enum(['exclusive', 'mixed', 'not_feeding', 'difficulty']).nullable().default(null),
  cordCare: z.enum(['clean_dry', 'infected', 'redness_discharge', 'applied_medicine']).nullable().default(null),
  notes: z.string().max(1000).nullable().default(null),
  nextVisitDateText: z.string().max(120).nullable().default(null),
  nextVisitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  missingFields: z.array(z.string().max(60)).default([]),
  confidences: z.record(z.string(), z.number().min(0).max(1)).default({})
});

const extractionResultSchema = z.object({
  transcript: z.string().max(4000).default(''),
  language: z.enum(['hi', 'bho', 'hinglish', 'en', 'mixed']).default('hi'),
  isHealthVisit: z.boolean().default(true),
  nonVisitReason: z.string().max(300).nullable().default(null),
  visits: z.array(extractedVisitItemSchema).default([])
});

const createVisitSchema = z.object({
  beneficiary: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid beneficiary ID'),
  type: z.enum(['ANC', 'PNC', 'HBNC', 'HBYC']),
  visitNumber: z.number().int().min(1).max(60).nullable().optional(),
  date: z.string().optional(),
  bp: z
    .object({
      systolic: z.number().min(30).max(300).nullable().optional(),
      diastolic: z.number().min(20).max(200).nullable().optional(),
      status: z.enum(['normal', 'high', 'low', 'critical']).nullable().optional()
    })
    .optional(),
  weightKg: z.number().min(0.3).max(250).nullable().optional(),
  hemoglobin: z.number().min(1).max(25).nullable().optional(),
  temperatureC: z.number().min(30).max(45).nullable().optional(),
  babyWeightKg: z.number().min(0.3).max(25).nullable().optional(),
  medicines: z.array(medicineItemSchema).optional(),
  dangerSigns: z.array(z.string().max(120)).optional(),
  dangerSignsChecked: z.boolean().optional(),
  breastfeedingStatus: z.enum(['exclusive', 'mixed', 'not_feeding', 'difficulty']).nullable().optional(),
  cordCare: z.enum(['clean_dry', 'infected', 'redness_discharge', 'applied_medicine']).nullable().optional(),
  notes: z.string().max(1000).optional(),
  nextVisitDate: z.string().nullable().optional(),
  rawTranscript: z.string().max(4000).optional(),
  language: z.enum(['hi', 'bho', 'hinglish', 'en', 'mixed']).optional(),
  confidence: z.record(z.string(), z.number().min(0).max(1)).optional(),
  status: z.enum(['draft', 'confirmed', 'synced']).optional(),
  clientId: z.string().min(4).max(100)
}).strict();

const beneficiaryInputSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  husbandOrFatherName: z.string().trim().min(2, 'Husband/Father name required').max(120),
  age: z.number().min(0).max(110),
  village: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit phone number required').optional().or(z.literal('')),
  type: z.enum(['pregnant', 'newborn', 'postnatal']),
  lmp: z.string().nullable().optional(),
  edd: z.string().nullable().optional(),
  dob: z.string().nullable().optional(),
  motherRef: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional()
}).strict();

module.exports = {
  medicineItemSchema,
  bpSchema,
  extractedVisitItemSchema,
  extractionResultSchema,
  createVisitSchema,
  beneficiaryInputSchema
};
