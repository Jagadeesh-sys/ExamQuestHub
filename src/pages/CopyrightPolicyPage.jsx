import React from 'react';
import { Link } from 'react-router-dom';
import {
  Scale,
  ShieldCheck,
  Image as ImageIcon,
  Mail,
  Flag,
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  FileText
} from 'lucide-react';
import Breadcrumbs from '../components/Breadcrumbs.jsx';

export default function CopyrightPolicyPage() {
  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <Breadcrumbs items={[{ label: 'Copyright & Attribution Policy' }]} />

      {/* Hero Header */}
      <section className="bg-[#0B1F3A] text-white rounded-3xl p-6 sm:p-8 border border-[#182B45] shadow-sm space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#F2BE4F]/40 text-[#F2BE4F] text-[11px] font-bold">
          <Scale className="w-3.5 h-3.5" />
          <span>Editorial &amp; Media Compliance</span>
        </div>
        <h1 className="font-heading font-extrabold text-2xl sm:text-3xl tracking-tight">
          Image Copyright, Attribution &amp; Takedown Policy
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
          ExamQuestHub is committed to accurate journalistic attribution, strict respect for intellectual property rights, and full transparency between article reference sources and visual media licences.
        </p>
      </section>

      {/* Policy Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E3EAF2] space-y-3">
          <div className="flex items-center gap-2 text-[#12345A]">
            <FileText className="w-5 h-5 text-[#2468B4]" />
            <h2 className="font-heading font-extrabold text-base">
              1. Article Sources vs. Image Credits
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Fact-checked exam news summaries may cite official government portals such as PIB, ministries, or regulatory notices as the <strong>Article Editorial Source</strong>. An article source is never automatically treated as the copyright owner of a photograph.
          </p>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Every displayed external photograph carries its own separated provenance record identifying the image source platform, original webpage URL, creator/copyright owner, and applicable licence terms.
          </p>
        </section>

        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E3EAF2] space-y-3">
          <div className="flex items-center gap-2 text-[#12345A]">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="font-heading font-extrabold text-base">
              2. Permitted Media &amp; Verification Gate
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            External photographs are only shown publicly after editorial verification confirms permissible licence rights (such as Public Domain, CC0, CC BY, CC BY-SA, documented Government Reuse Permission, Pexels/Unsplash/Pixabay Content Licences, Purchased Stock Licences, or Direct Written Permission).
          </p>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Any article whose external image lacks confirmed copyright provenance automatically displays a locally created ExamQuestHub topic illustration instead.
          </p>
        </section>

        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E3EAF2] space-y-3">
          <div className="flex items-center gap-2 text-[#12345A]">
            <ImageIcon className="w-5 h-5 text-[#2468B4]" />
            <h2 className="font-heading font-extrabold text-base">
              3. Representational &amp; AI Illustrations
            </h2>
          </div>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Event Photographs</strong> depict verified scenes from the actual announcement or event.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Representational Images</strong> and <strong>Original Graphics</strong> are explicitly labelled so learners are never misled about event photography.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#2468B4] shrink-0 mt-0.5" />
              <span>
                <strong>AI Generated Illustrations</strong> are marked clearly as illustrations rather than real news photography.
              </span>
            </li>
          </ul>
        </section>

        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E3EAF2] space-y-3">
          <div className="flex items-center gap-2 text-[#12345A]">
            <Flag className="w-5 h-5 text-amber-600" />
            <h2 className="font-heading font-extrabold text-base">
              4. Attribution Corrections &amp; Takedowns
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            If you are a photographer, agency, or rights holder who believes an image on ExamQuestHub lacks accurate attribution or requires prompt removal, please submit a notice directly from any Current Affairs article page using <strong>Image Credits &amp; Licence → Report Image Copyright Issue</strong>.
          </p>
          <div className="p-3.5 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] space-y-1.5 text-xs">
            <div className="font-bold text-[#12345A]">Direct Copyright &amp; Editorial Contacts</div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="mailto:contact@examquesthub.com?subject=Image%20Copyright%20or%20Takedown%20Notice"
                className="inline-flex items-center gap-1.5 font-bold text-[#2468B4] hover:underline"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>contact@examquesthub.com</span>
              </a>
              <span className="text-slate-300">•</span>
              <a
                href="mailto:corrections@examquesthub.com?subject=Image%20Attribution%20Update"
                className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#2468B4] hover:underline"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>corrections@examquesthub.com</span>
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Link
          to="/current-affairs"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Current Affairs</span>
        </Link>
        <Link
          to="/"
          className="text-xs font-semibold text-[#2468B4] hover:underline"
        >
          Return to Home
        </Link>
      </div>
    </div>
  );
}
