import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { askCandidateQA } from '../api/client';

export default function CandidateQAModal({ candidate, onClose }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'ai',
      text: `Hello! Ask me any question about ${candidate.name}'s resume and qualifications.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [error, setError] = useState('');

  const starterPrompts = [
    'What are their top technical skills?',
    'Summarize their work experience',
    'What is their educational background?',
  ];

  const handleAsk = async (promptToUse) => {
    const qText = promptToUse || question;
    if (!qText.trim()) return;
    const candidateId = candidate._id || candidate.id;
    setMessages((prev) => [...prev, { sender: 'user', text: qText, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
    if (!promptToUse) setQuestion('');
    setLoading(true);
    setError('');
    try {
      const res = await askCandidateQA(candidateId, qText);
      if (res.success && res.data) {
        setMessages((prev) => [...prev, { sender: 'ai', text: res.data.answer, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
      } else {
        setError(res.message || 'Failed to retrieve answer from resume.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error executing candidate Q&A.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="detail-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="detail-modal" style={{ maxWidth: '680px', padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div className="detail-modal-header" style={{ padding: '20px 24px' }}>
          <div>
            <div className="eyebrow"><Sparkles size={12} /> Resume AI Q&amp;A</div>
            <h2>{candidate.name}</h2>
            <p>Answers grounded in this candidate&apos;s uploaded resume.</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>

        <div style={{ padding: '12px 24px', background: 'var(--bg-inset)', borderBottom: '1px solid var(--border-subtle)', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {starterPrompts.map((prompt) => (
            <button key={prompt} className="btn-secondary" style={{ minHeight: '30px', padding: '0 12px', fontSize: '12.5px', borderRadius: '999px' }} onClick={() => handleAsk(prompt)} disabled={loading}>
              {prompt}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', minHeight: '240px', maxHeight: '420px' }}>
          {messages.map((msg, idx) => (
            <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.sender === 'user' ? 'flex-end' : 'flex-start' }}>
              <div style={{
                maxWidth: '84%',
                padding: '11px 14px',
                borderRadius: '12px',
                background: msg.sender === 'user' ? 'var(--accent)' : 'var(--bg-inset)',
                border: msg.sender === 'user' ? 'none' : '1px solid var(--border-color)',
                color: msg.sender === 'user' ? '#FFFFFF' : 'var(--text-main)',
                fontSize: '13.5px',
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
              }}>
                {msg.text}
              </div>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>{msg.timestamp}</span>
            </div>
          ))}
          {loading && <div style={{ fontSize: '13px', color: 'var(--accent)' }}>Searching resume…</div>}
          {error && <div className="state error" style={{ marginBottom: 0 }}>{error}</div>}
        </div>

        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: '10px', alignItems: 'flex-end' }}>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAsk(); } }}
            placeholder={`Ask about ${candidate.name}'s skills, experience, or education...`}
            rows={2}
            style={{ resize: 'none' }}
          />
          <button className="primary" onClick={() => handleAsk()} disabled={loading || !question.trim()} style={{ flex: 'none' }}>
            {loading ? 'Asking…' : 'Ask'}
          </button>
        </div>
      </div>
    </div>
  );
}
