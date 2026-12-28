const mongoose = require('mongoose');

const CandidateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    phone: { type: String, trim: true, default: '' },
    yearsExperience: { type: Number, default: null },
    coverLetter: { type: String, default: '' },
    notes: { type: [mongoose.Schema.Types.Mixed], default: [] },
    source: { type: String, enum: ['public', 'import'], default: 'import' },
    appliedJob: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null },
    resumeFileName: { type: String, default: '' },
    resumeFile: {
      data: { type: Buffer, default: undefined },
      contentType: { type: String, default: '' },
    },
    match: {
      score: { type: Number, default: null },
      summary: { type: String, default: '' },
      reasons: { type: [String], default: [] },
      matchedSkills: { type: [String], default: [] },
      missingSkills: { type: [String], default: [] },
      strengths: { type: [String], default: [] },
      areasToVerify: { type: [String], default: [] },
      jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null },
    },
    skills: {
      type: [String],
      default: [],
    },
    experience: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    education: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    rawText: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['Applied', 'Shortlisted', 'Interview Scheduled', 'Selected', 'Rejected', 'Screened', 'Interview', 'Offered'],
      default: 'Applied',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Candidate', CandidateSchema);
