'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Activity, Mail, Phone, MapPin, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import { Button } from '../../components/ui/button';
import { PublicHeader } from '../../components/layout/PublicHeader';
import { BrandLockup } from '../../components/ui/BrandLogo';
import { Input } from '../../components/ui/input';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedInfo, setSubmittedInfo] = useState<{ recipient?: string; message?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res: any = await api.post('/contact', {
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
      });

      if (res.success) {
        setSubmittedInfo({
          recipient: res.data?.recipient || 'pranithasaripudi@gmail.com',
          message: res.message,
        });
        setName('');
        setEmail('');
        setMessage('');
      } else {
        setError(res.message || 'Unable to send your message.');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to deliver inquiry. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#172033] font-sans flex flex-col">
      <PublicHeader />

      <main className="flex-1 py-16">
        <div className="mx-auto max-w-4xl px-6 space-y-10">
          <div className="text-center space-y-2 ws-fade-rise">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Get in Touch</h1>
            <p className="text-slate-600 text-sm">
              Inquiries sent here are delivered directly to the administrator inbox and portal notifications.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-7 rounded-xl bg-white border border-slate-200 space-y-5 ws-fade-rise ws-stagger-1">
              <h3 className="font-semibold text-base text-slate-900">Enterprise Support & Contacts</h3>
              <div className="space-y-4 text-xs text-slate-600">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-slate-700 shrink-0" />
                  <span>pranithasaripudi@gmail.com</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-slate-700 shrink-0" />
                  <span>+91 (080) 4122-WORK / +91 98765 43210</span>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-slate-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium block text-slate-900">Bengaluru Headquarters</span>
                    <span>12th Floor, Tower B, Brigade Signature Towers, Sannatammanahalli, Bengaluru, Karnataka – 562129</span>
                    <span className="block text-[11px] text-slate-500 mt-1">
                      Regional Branches: Lucknow &bull; Pune &bull; Noida
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-7 rounded-xl bg-white border border-slate-200 ws-fade-rise ws-stagger-2">
              {submittedInfo ? (
                <div className="text-center py-8 space-y-3">
                  <CheckCircle2 className="h-9 w-9 text-emerald-600 mx-auto" />
                  <h4 className="font-semibold text-sm text-slate-900">Message Sent to Admin</h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Delivered to <span className="font-medium text-slate-800">{submittedInfo.recipient}</span> and logged in the Admin Portal notifications.
                  </p>
                  <div className="pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSubmittedInfo(null)}
                    >
                      Send Another Message
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                  {error && (
                    <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md text-xs">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div>
                    <label className="font-medium text-slate-700 block mb-1">Your Name *</label>
                    <Input
                      placeholder="Priya Nair"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      minLength={2}
                      required
                    />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700 block mb-1">Corporate Email *</label>
                    <Input
                      type="email"
                      placeholder="priya@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700 block mb-1">Message *</label>
                    <textarea
                      rows={4}
                      placeholder="Tell us about your team size and workforce management requirements..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      minLength={5}
                      className="w-full rounded-md border border-slate-200 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-400"
                      required
                    />
                  </div>
                  <Button type="submit" variant="default" className="w-full" isLoading={isSubmitting}>
                    Send Message
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-8">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <BrandLockup size="xs" />
          <span>Centralized Team Workforce Operations</span>
        </div>
      </footer>
    </div>
  );
}
