import { useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink, Mail } from 'lucide-react';

interface ContactPageProps {
  onBack: () => void;
}

const EMAIL = 'gatharv63@gmail.com';
const INSTAGRAM_URL = 'https://www.instagram.com/atharv__gupta/';

export function ContactPage({ onBack }: ContactPageProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="visualizer-enter min-h-screen w-full bg-black text-white flex flex-col px-6 py-8 sm:py-12">
      <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col">
        {/* Back navigation */}
        <div className="mb-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-neutral-400 hover:text-white transition-colors py-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-500 rounded"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>

        {/* Top green heading */}
        <header className="mb-12">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-emerald-400">
            Contact Us
          </h1>
          <p className="mt-3 text-sm sm:text-base text-neutral-400 max-w-lg leading-relaxed">
            Reach out for collaborations, feedback on PathFinder, or just to connect.
          </p>
        </header>

        {/* Contact channels */}
        <main className="divide-y divide-neutral-800 border-t border-b border-neutral-800">
          {/* Email */}
          <div className="py-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-neutral-500">Email</p>
              <a
                href={`mailto:${EMAIL}`}
                className="mt-1 inline-flex items-center gap-2 font-mono text-base sm:text-lg text-white hover:text-emerald-400 transition-colors"
              >
                <Mail className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{EMAIL}</span>
              </a>
            </div>
            <button
              type="button"
              onClick={handleCopyEmail}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-200 border border-neutral-700 hover:border-emerald-500/60 hover:text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy Email</span>
                </>
              )}
            </button>
          </div>

          {/* Instagram */}
          <div className="py-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-neutral-500">Instagram</p>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-2 font-mono text-base sm:text-lg text-white hover:text-emerald-400 transition-colors"
              >
                <span>@atharv__gupta</span>
                <ExternalLink className="w-4 h-4 text-neutral-500" aria-hidden="true" />
              </a>
            </div>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-200 border border-neutral-700 hover:border-emerald-500/60 hover:text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <span>Open Profile</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          {/* LinkedIn (coming soon) */}
          <div className="py-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-neutral-500">LinkedIn</p>
              <p className="mt-1 text-base sm:text-lg text-neutral-400">
                LinkedIn profile coming soon
              </p>
            </div>
            <span className="text-xs font-mono text-neutral-500">Adding later</span>
          </div>
        </main>
      </div>
    </div>
  );
}
