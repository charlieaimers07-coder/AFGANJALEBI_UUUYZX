import { useEffect, useState } from 'react';
import { Gift, MessageCircle, X, Clock, ShieldCheck, Layers } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { CourseFolder } from '../types';

type Plan = { id: string; name: string; description: string; batch_ids: string[]; price: number; validity_days: number; is_active: boolean };
type RequestRow = { id: string; status: string; rejection_reason: string | null; created_at: string; plan_id: string };

const supportUrl = 'https://t.me/LeooSupportbot';
const field = 'w-full rounded-xl border border-[var(--leo-accent)]/25 bg-[var(--leo-input)] px-3 py-3 text-sm text-[var(--leo-text)] outline-none focus:border-[var(--leo-accent)]';

export function PaymentPortal({ folder, userId, onClose }: { folder: CourseFolder; userId: string; onClose: () => void }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [selected, setSelected] = useState('');
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [giftcard_number, setGiftcard_number] = useState('');
  const [giftcard_pin, setGiftcard_pin] = useState('');
  const [variable1, setVariable1] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = async () => {
    setLoading(true);
    const [p, r] = await Promise.all([
      // Fetch active plans, then match batch IDs in the browser. This avoids
      // PostgREST JSON/array containment differences between project schemas.
      supabase.from('leo_payment_plans').select('*').eq('is_active', true).order('price'),
      supabase.from('leo_purchase_requests').select('id,status,rejection_reason,created_at,plan_id').eq('student_id', userId).eq('requested_batch_id', folder.id).order('created_at', { ascending: false }),
    ]);
    if (p.error) {
      console.error('Payment plan loading failed:', p.error);
      setError(`Plans could not be loaded: ${p.error.message}`);
      setPlans([]);
    } else {
      const matchingPlans = (p.data || []).filter((plan: any) =>
        Array.isArray(plan.batch_ids) && plan.batch_ids.map(String).includes(String(folder.id))
      );
      setPlans(matchingPlans as Plan[]);
    }
    if (r.error) console.error('Purchase request history loading failed:', r.error);
    else setRequests((r.data || []) as RequestRow[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [folder.id, userId]);

  const submit = async () => {
    if (giftcard_number.length === 0) {
  setError('Please fill in GIFTCARD_NUMBER.');
  return;
}
    if (giftcard_pin.length === 0) {
  setError('Please fill in GIFTCARD_PIN.');
  return;
}
    if (!selected) { setError('Please select a plan.'); return; }
    if (!paymentScreenshot) { setError('Please upload your payment screenshot.'); return; }
    if (!paymentScreenshot.type.startsWith('image/')) { setError('Please select a valid image file.'); return; }
    if (paymentScreenshot.size > 5 * 1024 * 1024) { setError('Screenshot must be 5 MB or smaller.'); return; }
    setSending(true); setError(''); setSuccess('');
    const fileExtension = paymentScreenshot.name.split('.').pop()?.toLowerCase() || 'jpg';
    const screenshotPath = `${userId}/${Date.now()}-${crypto.randomUUID()}.${fileExtension}`;
    const { error: uploadError } = await supabase.storage.from('payment-screenshots').upload(screenshotPath, paymentScreenshot, {
      cacheControl: '3600',
      upsert: false,
      contentType: paymentScreenshot.type,
    });
    if (uploadError) {
      setSending(false);
      console.error('Payment screenshot upload failed:', uploadError);
      setError('Screenshot upload failed. Please try again or contact admin.');
      return;
    }
    const { data: screenshotData } = supabase.storage.from('payment-screenshots').getPublicUrl(screenshotPath);
    const { error: e } = await supabase.from('leo_purchase_requests').insert({
      student_id: userId,
      requested_batch_id: folder.id,
      plan_id: selected,
      giftcard_details: screenshotPath,
      giftcard_number: giftcard_number,
      giftcard_pin: giftcard_pin,
      status: 'pending',
    });
    setSending(false);
    if (e) { console.error('Purchase request submission failed:', e); setError('We could not submit your request. Please try again or contact admin.'); return; }
    setPaymentScreenshot(null);
    setGiftcard_number('');
    setGiftcard_pin('');
    setSuccess('Your request has been submitted. Admin will review it shortly.');
    await load();
  };

  return <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Batch payment portal">
    <section className="my-5 w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--leo-accent)]/40 bg-[var(--leo-panel)] shadow-2xl">
      <header className="flex items-start justify-between border-b border-[var(--leo-accent)]/25 p-5">
        <div><p className="font-mono text-[10px] tracking-[.25em] text-[var(--leo-accent)]">LEO ACCESS PORTAL</p><h2 className="mt-1 font-cinzel text-2xl font-bold text-[var(--leo-text)]">{folder.title}</h2><p className="mt-1 text-xs text-[var(--leo-accent-soft)]">Choose a plan that includes this batch</p></div>
        <button onClick={onClose} className="rounded-lg p-2 text-[var(--leo-accent-soft)] hover:bg-[var(--leo-surface)]" aria-label="Close"><X size={20}/></button>
      </header>
      <div className="max-h-[78vh] space-y-5 overflow-y-auto p-5">
        {requests.filter(r => r.status === 'rejected').slice(0,1).map(r => <div key={r.id} className="rounded-xl border border-red-500/40 bg-red-500/10 p-3"><p className="text-sm font-semibold text-red-300">Previous request rejected</p><p className="mt-1 text-xs text-[var(--leo-text)]">Reason: {r.rejection_reason || 'No reason provided.'}</p></div>)}
        {requests.some(r => r.status === 'pending') && <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">You already have a request awaiting admin review for this batch.</div>}
        <div>
          <h3 className="mb-3 flex items-center gap-2 font-semibold text-[var(--leo-text)]"><Layers size={16}/> Available plans</h3>
          {loading ? <p className="text-sm text-[var(--leo-accent-soft)]">Loading plans…</p> : plans.length === 0 ? <p className="rounded-xl border border-[var(--leo-accent)]/25 p-4 text-sm text-[var(--leo-accent-soft)]">No active plans currently include this batch. Contact admin for assistance.</p> :
          <div className="grid gap-3 sm:grid-cols-2">{plans.map(plan => <button type="button" key={plan.id} onClick={() => setSelected(plan.id)} className={`rounded-xl border p-4 text-left transition ${selected === plan.id ? 'border-[var(--leo-accent)] bg-[var(--leo-accent)]/10' : 'border-[var(--leo-accent)]/25 bg-[var(--leo-surface)] hover:border-[var(--leo-accent)]/50'}`}>
            <div className="flex items-start justify-between gap-2"><span className="font-semibold text-[var(--leo-text)]">{plan.name}</span><span className="font-mono text-lg font-bold text-[var(--leo-accent)]">₹{Number(plan.price).toLocaleString('en-IN')}</span></div>
            <p className="mt-1 text-xs text-[var(--leo-accent-soft)]">{plan.description}</p>
            <p className="mt-3 flex items-center gap-1 text-xs text-[var(--leo-text)]"><Clock size={13}/> {plan.validity_days == null || Number(plan.validity_days) === 0 ? 'Lifetime access' : `${Number(plan.validity_days)} days access`}</p>
            <p className="mt-1 text-[11px] text-[var(--leo-accent-soft)]">Includes: {plan.batch_ids.length} batch{plan.batch_ids.length === 1 ? '' : 'es'}</p>
            {selected === plan.id && <p className="mt-2 text-xs font-bold text-[var(--leo-accent)]">✓ Selected</p>}
          </button>)}</div>}
        </div>
        <div className="space-y-3 rounded-xl border border-[var(--leo-accent)]/25 bg-[var(--leo-surface)] p-4">
          <h3 className="flex items-center gap-2 font-semibold text-[var(--leo-text)]"><Gift size={16}/> Gift-card submission</h3>
          <p className="text-xs leading-5 text-[var(--leo-accent-soft)]">Upload a clear screenshot of your successful payment. Make sure the payment amount and status are visible.</p>
          <label className="block space-y-1 text-xs text-[var(--leo-accent-soft)]">
          GIFTCARD_NUMBER
          <input
          value={giftcard_number}
          onChange={e => setGiftcard_number(e.target.value)}
          required
          maxLength={500}
          autoComplete="off"
          placeholder="Enter GIFTCARD_NUMBER"
          className={field}
          />
          </label>
          <label className="block space-y-1 text-xs text-[var(--leo-accent-soft)]">
          GIFTCARD_PIN
          <input
          value={giftcard_pin}
          onChange={e => setGiftcard_pin(e.target.value)}
          required
          maxLength={500}
          autoComplete="off"
          placeholder="Enter GIFTCARD_PIN"
          className={field}
          />
          </label>
          <label className="block space-y-2 text-xs text-[var(--leo-accent-soft)]">
            Payment screenshot
            <input
              type="file"
              accept="image/*"
              required
              onChange={e => setPaymentScreenshot(e.target.files?.[0] || null)}
              className={field}
            />
            <span className="block text-[11px] opacity-75">Image files only · Maximum 5 MB</span>
            {paymentScreenshot && <span className="block break-all text-[11px] text-[var(--leo-text)]">Selected: {paymentScreenshot.name}</span>}
          </label>
          <button disabled={sending || loading || !plans.length || requests.some(r => r.status === 'pending')} onClick={() => void submit()} className="w-full rounded-xl bg-[var(--leo-accent)] px-4 py-3 text-sm font-bold text-[var(--leo-on-accent)] disabled:opacity-50">{sending ? 'Submitting…' : 'Submit for admin approval'}</button>
          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}{success && <p className="text-xs text-emerald-400">{success}</p>}
        </div>
        <div className="space-y-3 rounded-xl border border-[var(--leo-accent)]/25 p-4">
          <h3 className="font-semibold text-[var(--leo-text)]">Gift-card help</h3>
          <video controls playsInline preload="metadata" className="aspect-video w-full rounded-lg bg-black" src="/giftcard-demo.mp4">Your browser does not support embedded video.</video>
        </div>
        <a href={supportUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-xl border border-[var(--leo-accent)]/50 px-4 py-3 text-sm font-semibold text-[var(--leo-accent)]"><MessageCircle size={17}/> Contact Admin</a>
        <p className="flex items-center justify-center gap-2 text-center text-[10px] text-[var(--leo-accent-soft)]"><ShieldCheck size={13}/> Access is enabled only after admin approval.</p>
      </div>
    </section>
  </div>;
}
