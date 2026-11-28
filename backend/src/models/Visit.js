const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    quantity: {
      type: Number,
      default: null,
      min: 0,
      max: 1000
    },
    given: {
      type: Boolean,
      default: true
    }
  },
  { _id: false }
);

const bpSchema = new mongoose.Schema(
  {
    systolic: { type: Number, default: null, min: 30, max: 300 },
    diastolic: { type: Number, default: null, min: 20, max: 200 },
    status: { type: String, enum: ['normal', 'high', 'low', 'critical', null], default: null }
  },
  { _id: false }
);

const visitSchema = new mongoose.Schema(
  {
    beneficiary: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Beneficiary',
      required: true,
      index: true
    },
    ashaWorker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ASHAWorker',
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: ['ANC', 'PNC', 'HBNC', 'HBYC'],
      required: true
    },
    visitNumber: {
      type: Number,
      min: 1,
      max: 60,
      default: null
    },
    date: {
      type: Date,
      required: true,
      default: Date.now
    },
    bp: {
      type: bpSchema,
      default: () => ({ systolic: null, diastolic: null, status: null })
    },
    weightKg: {
      type: Number,
      default: null,
      min: 0.3,
      max: 250
    },
    hemoglobin: {
      type: Number,
      default: null,
      min: 1,
      max: 25
    },
    temperatureC: {
      type: Number,
      default: null,
      min: 30,
      max: 45
    },
    babyWeightKg: {
      type: Number,
      default: null,
      min: 0.3,
      max: 25
    },
    medicines: {
      type: [medicineSchema],
      default: []
    },
    dangerSigns: {
      type: [String],
      default: []
    },
    dangerSignsChecked: {
      type: Boolean,
      default: false
    },
    breastfeedingStatus: {
      type: String,
      enum: ['exclusive', 'mixed', 'not_feeding', 'difficulty', null],
      default: null
    },
    cordCare: {
      type: String,
      enum: ['clean_dry', 'infected', 'redness_discharge', 'applied_medicine', null],
      default: null
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    nextVisitDate: {
      type: Date,
      default: null
    },
    rawTranscript: {
      type: String,
      trim: true,
      maxlength: 4000,
      default: ''
    },
    language: {
      type: String,
      enum: ['hi', 'bho', 'hinglish', 'en', 'mixed'],
      default: 'hi'
    },
    confidence: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    status: {
      type: String,
      enum: ['draft', 'confirmed', 'synced'],
      default: 'confirmed'
    },
    riskFlag: {
      type: String,
      enum: ['none', 'watch', 'high'],
      default: 'none'
    },
    riskReasons: {
      type: [String],
      default: []
    },
    clientId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' }
  }
);

visitSchema.index({ ashaWorker: 1, clientId: 1 }, { unique: true });
visitSchema.index({ ashaWorker: 1, date: -1 });
visitSchema.index({ ashaWorker: 1, riskFlag: 1 });

module.exports = mongoose.model('Visit', visitSchema);
