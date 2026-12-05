// frontend/src/pages/legal/LegalPages.jsx
import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FaShieldAlt, FaFileContract, FaCookieBite, FaBalanceScale, FaGavel } from 'react-icons/fa';
import API from '../../services/api';
import { useToast } from '../../components/ui/ToastProvider';

const SECTIONS = {
  '/privacy': {
    title: 'Privacy Policy & Data Protection (GDPR / DPDPA)',
    icon: <FaShieldAlt className="text-[#00F2FE]" />,
    updated: 'December 2026',
    paragraphs: [
      'SocialVerse collects only the account, content, device-session, and safety telemetry required to operate real-time feeds, encrypted messaging, live audio/video streams, and abuse prevention.',
      'Your rights under GDPR and India DPDPA: You may export your complete personal archive in JSON format anytime from Settings > Privacy & Data, revoke active device sessions, manage cookie preferences, or request account deactivation or deletion.',
      'We do not sell personal contact identifiers to third-party data brokers. Uploaded media is processed through configured cloud object storage with strict origin and MIME validation.',
    ],
  },
  '/terms': {
    title: 'Terms of Service',
    icon: <FaFileContract className="text-[#00F2FE]" />,
    updated: 'December 2026',
    paragraphs: [
      'By creating a SocialVerse account, you confirm you meet the minimum age requirement (13+ years) and accept responsibility for content published through your account.',
      'You retain ownership of original posts, reels, stories, and marketplace listings you publish while granting SocialVerse a non-exclusive license to host, transcode, and display that content within the platform.',
      'Virtual currency ("SocialVerse Coins"), creator tips, and patron subscriptions operate strictly within platform ledger rules. Fraudulent chargebacks, bot manipulation, or harassment result in enforcement actions.',
    ],
  },
  '/guidelines': {
    title: 'Community Guidelines & Safety Charter',
    icon: <FaGavel className="text-[#10B981]" />,
    updated: 'December 2026',
    paragraphs: [
      'Respect human dignity: harassment, doxxing, hate speech, non-consensual intimate imagery, CSAM, self-harm promotion, and violent extremism are strictly prohibited and subject to immediate removal.',
      'Authentic participation: coordinated inauthentic behavior, spam automation, impersonation, and deceptive financial scams violate platform trust rules.',
      'Fair process: Users affected by moderation decisions can file an itemized appeal through the Safety & Trust Center (/report) or contact the Grievance Officer below.',
    ],
  },
  '/cookies': {
    title: 'Cookie & Local Storage Policy',
    icon: <FaCookieBite className="text-[#D4AF37]" />,
    updated: 'December 2026',
    paragraphs: [
      'Strictly Necessary Cookies: HTTP-only JWT refresh tokens and CSRF/session security state used to keep you authenticated across reloads.',
      'Preference Storage: Selected visual theme, dismissed consent state, feed tab preferences, and local post drafts stored securely in browser storage.',
      'Analytics & Telemetry: First-party product usage events used solely to compute aggregate DAU/MAU health, creator analytics, and service reliability.',
    ],
  },
  '/grievance': {
    title: 'Grievance Redressal & Compliance Officer (IT Rules / DPDPA)',
    icon: <FaBalanceScale className="text-[#F59E0B]" />,
    updated: 'December 2026',
    paragraphs: [
      'Pursuant to the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and India Digital Personal Data Protection Act (DPDPA), 2023, SocialVerse designates a dedicated Resident Grievance & Data Protection Officer.',
      'Grievance Officer: Trust & Compliance Desk (teamuniversal49@gmail.com) • Response SLA: Acknowledgment within 24 hours; resolution target within 15 days.',
      'Emergency takedown, impersonation, or data-erasure complaints can be lodged directly below or via Safety & Trust Center.',
    ],
  },
};

export default function LegalPages() {
  const { pathname } = useLocation();
  const section = SECTIONS[pathname] || SECTIONS['/privacy'];
  const { add: addToast } = useToast();
  const [grievanceSubject, setGrievanceSubject] = useState('');
  const [grievanceDetails, setGrievanceDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitGrievance = async (e) => {
    e.preventDefault();
    if (!grievanceSubject.trim() || !grievanceDetails.trim()) return;
    setSubmitting(true);
    try {
      await API.post('/extra/report', {
        reason: `[DPDPA/Grievance] ${grievanceSubject.trim()}`,
        details: grievanceDetails.trim(),
      });
      addToast('Grievance logged with Trust & Compliance Desk.', { type: 'success' });
      setGrievanceSubject('');
      setGrievanceDetails('');
    } catch (_) {
      addToast('Please sign in or email teamuniversal49@gmail.com to log a formal grievance.', { type: 'info' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8 pb-24 space-y-6">
      <div className="flex flex-wrap gap-2">
        {[
          { to: '/privacy', label: 'Privacy Policy' },
          { to: '/terms', label: 'Terms of Service' },
          { to: '/guidelines', label: 'Community Guidelines' },
          { to: '/cookies', label: 'Cookie Policy' },
          { to: '/grievance', label: 'Grievance / DPDPA' },
        ].map((nav) => (
          <Link
            key={nav.to}
            to={nav.to}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold border transition ${
              pathname === nav.to
                ? 'bg-[#00F2FE]/15 border-[#00F2FE]/50 text-[#00F2FE]'
                : 'bg-white/5 border-white/10 text-[#CBD5E1] hover:bg-white/10'
            }`}
          >
            {nav.label}
          </Link>
        ))}
      </div>

      <article className="rounded-[28px] border border-white/10 bg-[#070B14]/90 p-6 md:p-8 shadow-2xl space-y-5 text-[#F8FAFC]">
        <div className="flex items-center gap-3 border-b border-white/10 pb-4">
          <div className="p-3 rounded-2xl bg-white/5 text-xl">{section.icon}</div>
          <div>
            <h1 className="text-xl md:text-2xl font-black font-display">{section.title}</h1>
            <p className="text-xs text-[#CBD5E1]/60">Last updated: {section.updated}</p>
          </div>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-[#CBD5E1]">
          {section.paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        {pathname === '/grievance' && (
          <form onSubmit={handleSubmitGrievance} className="pt-4 border-t border-white/10 space-y-3">
            <h2 className="text-sm font-bold text-white">Submit Statutory Grievance / Data Request</h2>
            <input
              type="text"
              required
              value={grievanceSubject}
              onChange={(e) => setGrievanceSubject(e.target.value)}
              placeholder="Subject (e.g., Data Erasure Request / Content Notice)"
              className="w-full rounded-xl border border-white/15 bg-[#04070D] px-3.5 py-2.5 text-xs text-white"
            />
            <textarea
              rows={3}
              required
              value={grievanceDetails}
              onChange={(e) => setGrievanceDetails(e.target.value)}
              placeholder="Provide URLs, user handles, or details of your concern..."
              className="w-full rounded-xl border border-white/15 bg-[#04070D] p-3 text-xs text-white"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] text-xs font-bold text-white disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Grievance'}
            </button>
          </form>
        )}
      </article>
    </div>
  );
}
