// frontend/src/pages/support/SupportCenter.jsx
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../../services/api';
import {
  FaLifeRing,
  FaSearch,
  FaShieldAlt,
  FaLock,
  FaDollarSign,
  FaQuestionCircle,
  FaPaperPlane,
  FaCheckCircle,
  FaChevronDown,
  FaChevronUp,
  FaServer,
} from 'react-icons/fa';
import { useToast } from '../../components/ui/ToastProvider';
import Spinner from '../../components/common/Spinner';

const FAQS = [
  {
    category: 'Security & Account',
    icon: <FaLock className="text-[#2563EB]" />,
    items: [
      {
        q: 'How do I protect my account with Authenticator 2FA or session controls?',
        a: 'Navigate to Settings > Security. Enable TOTP Authenticator 2FA to generate backup recovery codes, and review or revoke active device sessions anytime.',
      },
      {
        q: 'What should I do if I suspect unauthorized login activity?',
        a: 'Open Settings > Security to inspect login history and revoke unfamiliar sessions immediately, then change your password.',
      },
    ],
  },
  {
    category: 'Creator Monetization',
    icon: <FaDollarSign className="text-[#15803D]" />,
    items: [
      {
        q: 'How do creator tips, subscriptions, and payouts work?',
        a: 'Supporters can tip posts, subscribe to your Creator Studio membership tiers, or purchase Marketplace items. Earned coins track in your Creator Wallet and can be submitted for payout.',
      },
      {
        q: 'How do I apply for a Verified Creator Badge?',
        a: 'Active creators can request verification review from the ticket form below under Verification Request.',
      },
    ],
  },
  {
    category: 'Privacy & Safety',
    icon: <FaShieldAlt className="text-[#B8914B]" />,
    items: [
      {
        q: 'How do Private Accounts, Muting, and Restrictions work?',
        a: 'Private accounts approve every follower before posts appear. Muting hides an author from your feed silently, while restricting blocks them from commenting on your posts.',
      },
      {
        q: 'How can I appeal a moderation decision?',
        a: 'Visit the Safety & Trust Center (/report) > Appeals tab or select Content Moderation Appeal below.',
      },
    ],
  },
];

export default function SupportCenter() {
  const [search, setSearch] = useState('');
  const [openFaq, setOpenFaq] = useState(null);
  const [ticket, setTicket] = useState({ category: 'General Inquiry', subject: '', message: '' });
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { add: addToast } = useToast();

  const handleTicketSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await API.post('/extra/report', {
        reason: `[${ticket.category}] ${ticket.subject}`,
        details: ticket.message,
      });
      setSubmitted(true);
      const ticketId = res.data?.ticketId ? String(res.data.ticketId).slice(-6).toUpperCase() : 'QUEUE';
      addToast(`Support ticket #${ticketId} submitted.`, { type: 'success' });
      setTicket({ category: 'General Inquiry', subject: '', message: '' });
    } catch (err) {
      addToast('Sign in required or service busy. Try again shortly.', { type: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 pb-24">
      <div className="mb-7 rounded-xl border border-white/[0.08] bg-[#12151C] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold text-[#2563EB]">
              <FaLifeRing /> Help Desk &amp; Resolution Center
            </div>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#ECEDF0] font-display">
              Support &amp; Knowledge Base
            </h1>
            <p className="mt-1.5 text-sm text-[#A1A7B3] max-w-xl">
              Find answers, review safety documentation, and file support or grievance requests.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]" />
            <div>
              <div className="text-xs font-semibold text-[#ECEDF0] flex items-center gap-1.5">
                <FaServer className="text-[#15803D]" /> Service Status: Operational
              </div>
              <div className="text-[11px] text-[#6E7482] font-mono">API &amp; WebSocket Cluster</div>
            </div>
          </div>
        </div>

        <div className="relative mt-5">
          <FaSearch className="absolute left-3.5 top-3.5 text-[#6E7482]" size={14} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search FAQs, policies, verification, and security settings"
            className="w-full pl-10 p-3 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-[#ECEDF0] placeholder-[#6E7482] outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div className="space-y-4 mb-10">
        <h2 className="text-lg font-semibold text-[#ECEDF0] flex items-center gap-2 font-display">
          <FaQuestionCircle className="text-[#2563EB]" /> Frequently Asked Questions
        </h2>

        <div className="grid md:grid-cols-2 gap-4">
          {FAQS.map((category, catIdx) => (
            <div
              key={catIdx}
              className="p-5 rounded-xl bg-[#12151C] border border-white/[0.08]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#ECEDF0] mb-3.5">
                {category.icon}
                <span>{category.category}</span>
              </div>

              <div className="space-y-3">
                {category.items
                  .filter(
                    (it) =>
                      !search ||
                      it.q.toLowerCase().includes(search.toLowerCase()) ||
                      it.a.toLowerCase().includes(search.toLowerCase())
                  )
                  .map((item, itemIdx) => {
                    const id = `${catIdx}-${itemIdx}`;
                    const isOpen = openFaq === id;
                    return (
                      <div key={itemIdx} className="border-b border-white/[0.06] pb-2.5 last:border-none">
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? null : id)}
                          className="w-full text-left font-medium text-xs text-[#ECEDF0] hover:text-[#2563EB] transition-colors flex items-center justify-between gap-2"
                        >
                          <span>{item.q}</span>
                          {isOpen ? <FaChevronUp size={10} /> : <FaChevronDown size={10} />}
                        </button>
                        {isOpen && (
                          <p className="mt-2 text-xs text-[#A1A7B3] leading-relaxed">
                            {item.a}
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-6 rounded-xl bg-[#12151C] border border-white/[0.08]">
        <h2 className="text-lg font-semibold text-[#ECEDF0] mb-1.5 font-display flex items-center gap-2">
          <FaPaperPlane className="text-[#2563EB]" /> Submit Support Ticket
        </h2>
        <p className="text-xs text-[#A1A7B3] mb-5">
          Need assistance with an account, payout, or moderation review? File a ticket below.
        </p>

        {submitted ? (
          <div className="p-6 rounded-xl bg-[#0B0D11] border border-white/10 text-center">
            <FaCheckCircle className="text-[#15803D] text-2xl mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-[#ECEDF0]">Ticket Dispatched</h3>
            <p className="text-xs text-[#A1A7B3] mt-1">
              Your request is in the review queue.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="mt-4 px-4 py-2 rounded-lg bg-[#181C26] text-xs font-semibold text-[#ECEDF0]"
            >
              Submit Another Request
            </button>
          </div>
        ) : (
          <form onSubmit={handleTicketSubmit} className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#A1A7B3] mb-1.5">
                  Category
                </label>
                <select
                  value={ticket.category}
                  onChange={(e) => setTicket({ ...ticket, category: e.target.value })}
                  className="w-full p-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-[#ECEDF0] outline-none focus:border-[#2563EB]"
                >
                  <option value="General Inquiry">General Inquiry</option>
                  <option value="Account Security & Access">Account Security &amp; Access</option>
                  <option value="Content Moderation Appeal">Content Moderation Appeal</option>
                  <option value="Harassment & Safety Report">Harassment &amp; Safety Report</option>
                  <option value="Creator Payout & Wallet">Creator Payout &amp; Wallet Issue</option>
                  <option value="Verification Request">Verification Request</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A7B3] mb-1.5">
                  Subject
                </label>
                <input
                  type="text"
                  value={ticket.subject}
                  onChange={(e) => setTicket({ ...ticket, subject: e.target.value })}
                  placeholder="Brief summary of the issue"
                  required
                  className="w-full p-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-[#ECEDF0] placeholder-[#6E7482] outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A7B3] mb-1.5">
                Details
              </label>
              <textarea
                value={ticket.message}
                onChange={(e) => setTicket({ ...ticket, message: e.target.value })}
                placeholder="Provide usernames, URLs, or timestamps if applicable."
                required
                rows={4}
                className="w-full p-3 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-[#ECEDF0] placeholder-[#6E7482] outline-none focus:border-[#2563EB] resize-none leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-[#F8FAFC] text-xs font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {sending ? <><Spinner className="border-current" /> Sending...</> : 'Send Support Request'}
            </button>
          </form>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-4 text-xs text-[#A1A7B3] justify-center">
        <Link to="/privacy" className="hover:text-[#ECEDF0] underline">Privacy Policy</Link>
        <Link to="/terms" className="hover:text-[#ECEDF0] underline">Terms of Service</Link>
        <Link to="/guidelines" className="hover:text-[#ECEDF0] underline">Community Guidelines</Link>
        <Link to="/cookies" className="hover:text-[#ECEDF0] underline">Cookie Policy</Link>
        <Link to="/grievance" className="hover:text-[#ECEDF0] underline">DPDPA / Grievance Officer</Link>
      </div>
    </div>
  );
}
