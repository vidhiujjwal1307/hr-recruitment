const mongoose = require('mongoose');

const JobSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    department: { type: String, trim: true, default: '' },
    description: {
      type: String,
      required: true,
    },
    requirements: {
      type: [String],
      default: [],
    },
    experienceRequired: { type: String, trim: true, default: '' },
    education: { type: String, trim: true, default: '' },
    employmentType: { type: String, trim: true, default: '' },
    location: {
      type: String,
      default: 'Remote',
    },
    status: {
      type: String,
      enum: ['open', 'closed', 'draft'],
      default: 'open',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Job', JobSchema);
