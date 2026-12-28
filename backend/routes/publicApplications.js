const express = require('express');
const mongoose = require('mongoose');
const upload = require('../middleware/upload');
const Candidate = require('../models/Candidate');
const Job = require('../models/Job');
const { parseResume } = require('../services/resumeParser');
const { matchCandidateToJob } = require('../services/matcher');

const router = express.Router();

router.get('/jobs', async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) return res.status(503).json({ success: false, message: 'Public jobs are unavailable.' });
    const jobs = await Job.find({ status: 'open' }).select('title department description requirements experienceRequired education employmentType location status createdAt').sort({ createdAt: -1 });
    return res.json({ success: true, data: jobs });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load public jobs.' });
  }
});

router.get('/jobs/:id', async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ success: false, message: 'Job not found.' });
    const job = await Job.findOne({ _id: req.params.id, status: 'open' }).select('title department description requirements experienceRequired education employmentType location status');
    if (!job) return res.status(404).json({ success: false, message: 'Job not found or is no longer active.' });
    return res.json({ success: true, data: job });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load job.' });
  }
});

router.post('/jobs/:id/applications', upload.single('resume'), async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ success: false, message: 'Job not found.' });
    const job = await Job.findOne({ _id: req.params.id, status: 'open' });
    if (!job) return res.status(404).json({ success: false, message: 'Job not found or is no longer active.' });

    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const education = String(req.body.education || '').trim();
    const yearsExperience = req.body.yearsExperience === '' ? null : Number(req.body.yearsExperience);
    const coverLetter = String(req.body.coverLetter || '').trim();

    if (!name || !email || !req.file) return res.status(400).json({ success: false, message: 'Name, email, and resume are required.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    if (yearsExperience != null && (!Number.isFinite(yearsExperience) || yearsExperience < 0)) return res.status(400).json({ success: false, message: 'Years of experience must be a positive number.' });

    const existing = await Candidate.findOne({ email, appliedJob: job._id });
    if (existing) return res.status(409).json({ success: false, message: 'An application with this email already exists for this job.' });

    const parsed = await parseResume(req.file.buffer, req.file.mimetype);
    const candidate = new Candidate({
      name: name || parsed.name,
      email,
      phone: phone || parsed.phone || '',
      yearsExperience,
      coverLetter,
      education: education ? [{ institution: '', degree: education, year: '' }] : parsed.education,
      experience: parsed.experience,
      skills: parsed.skills,
      rawText: parsed.rawText,
      appliedJob: job._id,
      resumeFileName: req.file.originalname,
      resumeFile: { data: req.file.buffer, contentType: req.file.mimetype },
      source: 'public',
      status: 'Applied',
    });

    const evaluation = await matchCandidateToJob(candidate, job);
    candidate.match = {
      score: evaluation.matchScore,
      summary: evaluation.summary,
      reasons: evaluation.reasons,
      matchedSkills: evaluation.matchedSkills,
      missingSkills: evaluation.missingSkills,
      strengths: evaluation.strengths || [],
      areasToVerify: evaluation.areasToVerify || [],
      jobId: job._id,
    };
    await candidate.save();
    return res.status(201).json({ success: true, message: 'Application submitted successfully.', data: { candidateId: candidate._id } });
  } catch (error) {
    console.error('Public application error:', error);
    return res.status(500).json({ success: false, message: 'Unable to submit application.' });
  }
});

module.exports = router;
