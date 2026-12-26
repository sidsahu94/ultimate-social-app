// frontend/src/pages/legal/LegalPages.jsx
import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FaShieldAlt, FaFileContract, FaCookieBite, FaBalanceScale, FaGavel } from 'react-icons/fa';
import API from '../../services/api';
import { useToast } from '../../components/ui/ToastProvider';

const SECTIONS = {
  '/privacy': {
    title: 'Privacy Policy & Data Protection (GDPR / DPDPA 2023)',
    icon: <FaShieldAlt className="text-[#C9957A]" />,
    updated: 'December 2026',
    paragraphs: [
      'SocialVerse collects only the account, content, device-session, and safety telemetry strictly necessary to operate feeds, direct messaging, live audio/video streams, creator subscriptions, and abuse prevention.',
      'Lawful basis & consent withdrawal (GDPR Art. 6-7 / India DPDPA Sec. 6): You may withdraw consent for optional analytics/cookies anytime, export your personal archive in JSON format from Settings > Privacy & Data, revoke active device sessions, or deactivate/delete your account.',
      'Retention schedule: Active account records persist while your account remains open. Deleted accounts are scrubbed immediately from active profiles and purged from operational backups according to rolling retention windows (up to 30 days), except records required by applicable law, tax, fraud prevention, or active safety investigations.',
      'We do not sell personal contact identifiers to data brokers. Uploaded media is processed through configured cloud object storage with strict origin, MIME, and size validation. Notice on local storage: short-lived access tokens are held client-side solely to authenticate WebSocket/API calls while long-lived refresh tokens remain strictly in HttpOnly cookies.',
    ],
  },
  '/terms': {
    title: 'Terms of Service',
    icon: <FaFileContract className="text-[#C9957A]" />,
    updated: 'December 2026',
    paragraphs: [
      'Eligibility: You must be at least 13 years old (or the minimum digital consent age in your jurisdiction) to create a SocialVerse account. Under-13 registration is strictly prohibited.',
      'User Content & License: You retain ownership of original posts, reels, stories, and marketplace listings you publish while granting SocialVerse a limited, non-exclusive, revocable license to host, transcode, distribute, and display that content to operate the platform.',
      'Virtual Currency & Creator Support: SocialVerse Coins, promotional bonuses, tips, marketplace orders, and patron subscriptions are governed by platform ledger rules. Promotional bonus coins (including daily rewards) carry no cash value and cannot be withdrawn or redeemed as legal tender. Fraudulent chargebacks, bot manipulation, or wash-trading result in account suspension.',
      'AI-Assisted Drafting Disclosure: Optional caption suggestions returned by the Writing Assistant are generated via configured language models or deterministic templates strictly as drafts for human review. Users remain solely responsible for content they choose to publish.',
      'Disclaimer & Governing Law: Services are provided "as is" to the maximum extent permitted by law. These terms are governed by applicable laws of the operator jurisdiction (India, subject to mandatory consumer protections in your residence). Disputes unresolved via the Grievance Officer may proceed to competent courts or binding arbitration as permitted by law.',
    ],
  },
  '/guidelines': {
    title: 'Community Guidelines, Copyright & Safety Charter',
    icon: <FaGavel className="text-[#23827A]" />,
    updated: 'December 2026',
    paragraphs: [
      'Zero Tolerance: Harassment, doxxing, hate speech, non-consensual intimate imagery, CSAM/CSAE, self-harm promotion, terrorism, and violent extremism are strictly prohibited and subject to immediate removal and law-enforcement escalation where legally required.',
      'Authentic Participation: Coordinated inauthentic behavior, spam automation, impersonation, deceptive financial scams, and unauthorized credential phishing violate platform trust rules.',
      'Copyright & DMCA Notice-and-Takedown: Rights holders may submit takedown notices containing (a) identification of the copyrighted work, (b) exact URL of the allegedly infringing post, (c) good-faith statement, and (d) contact details via the Grievance / Compliance form below.',
      'Appeals & Due Process: Users affected by moderation actions may submit an itemized appeal through the Safety & Trust Center (/report) or request human review via the Grievance Officer.',
    ],
  },
  '/cookies': {
    title: 'Cookie & Local Storage Policy',
    icon: <FaCookieBite className="text-[#C9957A]" />,
    updated: 'December 2026',
    paragraphs: [
      'Strictly Necessary Cookies: HttpOnly JWT refresh tokens and authentication security state used to keep sessions active and protect against CSRF/replay attacks.',
      'Preference & Session Storage: Selected theme palette, dismissed cookie-consent choice, feed scope tabs, and local post drafts stored in browser storage.',
      'Optional Analytics & Telemetry: First-party product usage events used solely to compute aggregate DAU/MAU reliability metrics. You can decline optional telemetry anytime from the consent banner.',
    ],
  },
  '/grievance': {
    title: 'Grievance Redressal & Compliance Officer (IT Rules 2021 / DPDPA 2023)',
    icon: <FaBalanceScale className="text-[#C9957A]" />,
    updated: 'December 2026',
    paragraphs: [
      'Pursuant to Rule 3(2) of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and India Digital Personal Data Protection Act (DPDPA), 2023, SocialVerse maintains a dedicated Grievance & Data Protection Desk.',
      'Designated Officer: Resident Grievance & Data Protection Officer, SocialVerse Trust & Compliance Desk (contact: teamuniversal49@gmail.com; replace with corporate domain & registered office postal address prior to public launch).',
      'Statutory Response SLA: Acknowledgment within 24 hours; resolution target within 15 days from receipt (24 hours for urgent non-consensual imagery or impersonation takedown requests).',
      'No account is required to file a statutory takedown, copyright/DMCA, impersonation, or DPDPA erasure request using the form below.',
    ],
  },
};

export default function LegalPages() {
  const { pathname } = useLocation();
  const section = SECTIONS[pathname] || SECTIONS['/privacy'];
  const { add: addToast } = useToast();
  const [contactEmail, setContactEmail] = useState('');
  const [grievanceSubject, setGrievanceSubject] = useState('');
  const [grievanceDetails, setGrievanceDetails] = useState('');
  const [ticketRef, setTicketRef] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitGrievance = async (e) => {
    e.preventDefault();
    if (!contactEmail.trim() || !grievanceSubject.trim() || !grievanceDetails.trim()) return;
    setSubmitting(true);
    setTicketRef('');
    try {
      const res = await API.post('/extra/grievance', {
        contactEmail: contactEmail.trim(),
        subject: grievanceSubject.trim(),
        details: grievanceDetails.trim(),
      });
      const id = res.data?.ticketId || '';
      setTicketRef(String(id));
      addToast('Grievance logged with Trust & Compliance Desk.', { type: 'success' });
      setGrievanceSubject('');
      setGrievanceDetails('');
    } catch (err) {
      addToast(
        err?.response?.data?.message || 'Unable to submit grievance right now. Please try again later.',
        { type: 'error' }
      );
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
            className={`px-3.5 py-2 rounded text-xs font-semibold border transition-colors ${
              pathname === nav.to
                ? 'bg-[#C9957A]/15 border-[#C9957A]/50 text-[#C9957A]'
                : 'bg-[#141013] border-[#C9CED6]/12 text-[#C9CED6] hover:bg-[#1E181B]'
            }`}
          >
            {nav.label}
          </Link>
        ))}
      </div>

      <article className="rounded border border-[#C9CED6]/15 bg-[#1A1518] p-6 md:p-8 space-y-5 text-[#EFE7DC]">
        <div className="flex items-center gap-3 border-b border-[#C9CED6]/12 pb-4">
          <div className="p-3 rounded bg-[#141013] border border-[#C9CED6]/12 text-xl">{section.icon}</div>
          <div>
            <h1 className="text-xl md:text-2xl font-semibold font-display">{section.title}</h1>
            <p className="text-xs text-[#9E968E]">Last updated: {section.updated}</p>
          </div>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-[#C9CED6]">
          {section.paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        {pathname === '/grievance' && (
          <form onSubmit={handleSubmitGrievance} className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
            <h2 className="text-sm font-semibold text-[#EFE7DC]">Submit Statutory Grievance, Takedown, or Data Request</h2>
            <input
              type="email"
              required
              aria-label="Contact email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Your contact email for acknowledgment"
              className="w-full rounded border border-[var(--border-subtle)] bg-[#141013] px-3.5 py-2.5 text-xs text-[#EFE7DC] placeholder-[#9E968E] focus:outline-none focus:border-[#C9957A]"
            />
            <input
              type="text"
              required
              aria-label="Grievance subject"
              value={grievanceSubject}
              onChange={(e) => setGrievanceSubject(e.target.value)}
              placeholder="Subject (e.g., Data Erasure Request / Copyright Notice / Impersonation)"
              className="w-full rounded border border-[var(--border-subtle)] bg-[#141013] px-3.5 py-2.5 text-xs text-[#EFE7DC] placeholder-[#9E968E] focus:outline-none focus:border-[#C9957A]"
            />
            <textarea
              rows={3}
              required
              aria-label="Grievance details"
              value={grievanceDetails}
              onChange={(e) => setGrievanceDetails(e.target.value)}
              placeholder="Provide URLs, user handles, or details of your concern"
              className="w-full rounded border border-[var(--border-subtle)] bg-[#141013] p-3 text-xs text-[#EFE7DC] placeholder-[#9E968E] focus:outline-none focus:border-[#C9957A]"
            />
            {ticketRef && (
              <p className="text-xs font-mono text-[#23827A]" role="status">
                Reference Ticket ID: {ticketRef}
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded bg-[#C9957A] hover:bg-[#D6A68D] text-xs font-semibold text-[#140F12] transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Grievance'}
            </button>
          </form>
        )}
      </article>
    </div>
  );
}
