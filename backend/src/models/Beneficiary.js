const mongoose = require('mongoose');
const { normalizeForSearch } = require('../utils/transliterate');

const beneficiarySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    normalizedName: {
      type: String,
      index: true
    },
    husbandOrFatherName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    age: {
      type: Number,
      required: true,
      min: 0,
      max: 110
    },
    village: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    phone: {
      type: String,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Valid 10-digit mobile number required'],
      required: false
    },
    type: {
      type: String,
      enum: ['pregnant', 'newborn', 'postnatal'],
      required: true
    },
    lmp: {
      type: Date,
      required: false
    },
    edd: {
      type: Date,
      required: false
    },
    dob: {
      type: Date,
      required: false
    },
    motherRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Beneficiary',
      required: false
    },
    ashaWorker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ASHAWorker',
      required: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

beneficiarySchema.index({ ashaWorker: 1, name: 1 });
beneficiarySchema.index({ ashaWorker: 1, normalizedName: 1 });
beneficiarySchema.index({ name: 'text', husbandOrFatherName: 'text', village: 'text' });

beneficiarySchema.pre('save', function setNormalizedName(next) {
  if (this.isModified('name') || !this.normalizedName) {
    this.normalizedName = normalizeForSearch(this.name);
  }
  next();
});

beneficiarySchema.pre('findOneAndUpdate', function setUpdatedNormalizedName(next) {
  const update = this.getUpdate();
  if (update && update.name) {
    update.normalizedName = normalizeForSearch(update.name);
  } else if (update && update.$set && update.$set.name) {
    update.$set.normalizedName = normalizeForSearch(update.$set.name);
  }
  next();
});

module.exports = mongoose.model('Beneficiary', beneficiarySchema);
