import axios from 'axios';

const getApiBaseUrl = () => {
  const rawEnv = import.meta.env.VITE_API_BASE_URL ? String(import.meta.env.VITE_API_BASE_URL).trim() : '';

  if (rawEnv && rawEnv.startsWith('http')) {
    const cleanEnv = rawEnv.replace(/\/+$/, '');
    return cleanEnv.endsWith('/api') ? cleanEnv : `${cleanEnv}/api`;
  }

  if (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return '/api';
  }

  throw new Error(
    'VITE_API_BASE_URL is not configured. Set it to the public FastAPI backend URL and redeploy.'
  );
};

const API_BASE = getApiBaseUrl();

const apiClient = axios.create({
  baseURL: API_BASE,
  timeout: 45000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const requestUrl = String(error.config?.url || '');
      if (!requestUrl.startsWith('/auth/') || requestUrl === '/auth/me') {
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        if (!window.location.pathname.startsWith('/jobs') && !window.location.pathname.startsWith('/apply/')) {
          window.dispatchEvent(new CustomEvent('hi-session-expired'));
        }
      }
    }
    return Promise.reject(error);
  }
);

export const uploadResume = async (formData) => {
  const response = await apiClient.post('/resume/upload-resume', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const uploadBulkResumes = async (formData) => {
  const response = await apiClient.post('/resume/upload-bulk', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const getCandidates = async () => {
  const response = await apiClient.get('/resume/candidates');
  return response.data;
};

export const updateCandidateStatus = async (candidateId, status) => {
  const response = await apiClient.patch(`/resume/candidates/${candidateId}/status`, { status });
  return response.data;
};

export const askCandidateQA = async (candidateId, question) => {
  const response = await apiClient.post('/resume/qa', { candidateId, question });
  return response.data;
};

export const getAnalyticsData = async () => {
  const response = await apiClient.get('/resume/analytics');
  return response.data;
};

export const deleteCandidate = async (candidateId) => {
  const response = await apiClient.delete(`/resume/candidates/${candidateId}`);
  return response.data;
};

export const downloadCandidateResume = async (candidateId) => {
  const response = await apiClient.get(`/resume/candidates/${candidateId}/resume`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.click();
  window.URL.revokeObjectURL(url);
};

export const createJob = async (jobData) => {
  const response = await apiClient.post('/jobs', jobData);
  return response.data;
};

export const deleteJob = async (jobId) => {
  const response = await apiClient.delete(`/jobs/${jobId}`);
  return response.data;
};

export const updateJob = async (jobId, jobData) => {
  const response = await apiClient.put(`/jobs/${jobId}`, jobData);
  return response.data;
};

export const updateJobStatus = async (jobId, status) => {
  const response = await apiClient.patch(`/jobs/${jobId}/status`, { status });
  return response.data;
};

export const getJobs = async () => {
  const response = await apiClient.get('/jobs');
  return response.data;
};

export const getPublicJobs = async () => {
  const response = await apiClient.get('/public/jobs');
  return response.data;
};

export const getPublicJob = async (jobId) => {
  const response = await apiClient.get(`/public/jobs/${jobId}`);
  return response.data;
};

export const submitPublicApplication = async (jobId, formData) => {
  const response = await apiClient.post(`/public/jobs/${jobId}/applications`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

export const matchCandidate = async (candidateId, jobId) => {
  const response = await apiClient.post('/match', { candidateId, jobId });
  return response.data;
};

export const generateQuestions = async (candidateId, jobId) => {
  const response = await apiClient.post('/questions/generate', { candidateId, jobId });
  return response.data;
};

export const scheduleInterview = async (scheduleData) => {
  const response = await apiClient.post('/schedule', scheduleData);
  return response.data;
};

export const getInterviews = async () => {
  const response = await apiClient.get('/schedule');
  return response.data;
};

export const updateInterviewStatus = async (interviewId, status) => {
  const response = await apiClient.patch(`/schedule/${interviewId}/status`, { status });
  return response.data;
};

export const rescheduleInterview = async (interviewId, scheduleData) => {
  const response = await apiClient.put(`/schedule/${interviewId}`, scheduleData);
  return response.data;
};

export default apiClient;
