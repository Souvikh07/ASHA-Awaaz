const mongoose = require('mongoose');

const ashaWorkerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required']
    },
    village: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    block: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    district: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    state: {
      type: String,
      required: true,
      trim: true,
      default: 'Bihar',
      maxlength: 60
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    preferredLanguage: {
      type: String,
      enum: ['hi', 'bho', 'hinglish', 'en'],
      default: 'hi'
    }
  },
  {
    timestamps: true
  }
);

ashaWorkerSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    phone: this.phone,
    village: this.village,
    block: this.block,
    district: this.district,
    state: this.state,
    preferredLanguage: this.preferredLanguage,
    createdAt: this.createdAt
  };
};

module.exports = mongoose.model('ASHAWorker', ashaWorkerSchema);
