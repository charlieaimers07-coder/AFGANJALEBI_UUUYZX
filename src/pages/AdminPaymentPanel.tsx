import { useEffect, useState } from 'react';
import { Check, XCircle, Plus, RefreshCw, Infinity as InfinityIcon, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Batch = { id: string; title: string; is_active: boolean };
type Plan = { id: string; name: string; description: string; batch_ids: string[]; price: number; validity_days: number | null; is_active: boolean };
type PurchaseRequest = {
  id: string; student_id: string; requested_batch_id: string; plan_id: string | null;
  giftcard_details: string; giftcard_number?: string | null; giftcard_pin?: string | null;
  status: string; rejection_reason: string | null; created_at: string;
  profiles?: { full_name: string; email: string } | null;
};

const field = 'w-full rounded-xl border border-orange-900 bg-[var(--leo-input)] p-3 text-sm text-orange-50 outline-none focus:border-amber-500';
const panel = 'rounded-2xl border border-orange-950 bg-[var(--leo-panel)] p-4 sm:p-6';

const isImagePath = (value: string) =>
  /\.(?:jpe?g|png|webp|gif|bmp)(?:[?#].*)?$/i.test(value.trim());

function parseSubmissionDetails(raw: string) {
  const fields: Array<{ label: string; value: string }> = [];
  let imagePath = '';

  const addValue = (label: string, value: unknown) => {
    const stringValue = value == null ? '' : String(value);
    if (!stringValue) return;
    if (isImagePath(stringValue) || /^(?:image|photo|screenshot|payment[_ -]?screenshot)$/i.test(label.trim()) && stringValue) {
      imagePath = stringValue.trim();
      return;
    }
    fields.push({ label, value: stringValue });
  };

  if (!raw) return { fields, imagePath };

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      Object.entries(parsed).forEach(([key, value]) => addValue(key, value));
      return { fields, imagePath };
    }
  } catch {
    // The existing submission may be plain text rather than JSON.
  }

  raw.split(/\r?\n/).forEach((line) => {
    if (!line.trim()) return;
    if (isImagePath(line)) {
      imagePath = line.trim();
      return;
    }
    const separator = line.indexOf(':');
    if (separator >= 0) {
      const label = line.slice(0, separator).trim();
      const value = line.slice(separator + 1);
      addValue(label || 'Details', value);
    } else {
      fields.push({ label: 'Details', value: line });
    }
  });

  return { fields, imagePath };
}

export function AdminPaymentPanel({ batches }: { batches: Batch[] }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [submissionImageUrls, setSubmissionImageUrls] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [days, setDays] = useState('30');
  const [lifetime, setLifetime] = useState(false);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    setBusy(true);
    setError('');

    try {
      const [p, r, people] = await Promise.all([
        supabase.from('leo_payment_plans').select('*').order('created_at', { ascending: false }),
        supabase.from('leo_purchase_requests').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('id,full_name,email'),
      ]);

      if (p.error || r.error || people.error) {
        setError(p.error?.message || r.error?.message || people.error?.message || 'Could not load payment data.');
      }

      const profileById = new Map((people.data || []).map((person: any) => [person.id, person]));
      const loadedRequests = (r.data || []).map((request: any) => ({
        ...request,
        profiles: profileById.get(request.student_id) || null,
      })) as PurchaseRequest[];

      const imageUrls: Record<string, string> = {};
      await Promise.all(loadedRequests.map(async (request) => {
        const { imagePath } = parseSubmissionDetails(request.giftcard_details || '');
        if (!imagePath) return;

        const storagePath = imagePath.replace(/^payment-screenshots\//, '');
        const { data: signedImage, error: signedImageError } = await supabase
          .storage
          .from('payment-screenshots')
          .createSignedUrl(storagePath, 60 * 60);

        if (!signedImageError && signedImage?.signedUrl) {
          imageUrls[request.id] = signedImage.signedUrl;
        }
      }));

      setPlans((p.data || []) as Plan[]);
      setRequests(loadedRequests);
      setSubmissionImageUrls(imageUrls);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load payment data.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleBatch = (id: string) =>
    setBatchIds(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);

  const savePlan = async () => {
    setError('');
    setMessage('');

    if (!name.trim() || price === '' || !Number.isFinite(Number(price)) || Number(price) < 0 || (!lifetime && (!days || !Number.isInteger(Number(days)) || Number(days) < 1)) || !batchIds.length) {
      setError('Enter a plan name, valid price, validity and at least one batch.');
      return;
    }

    if (batchIds.length > 3) {
      setError('A plan can include a maximum of three batches.');
      return;
    }

    setBusy(true);
    const validityDays = lifetime ? null : Math.trunc(Number(days));
    const selectedBatchIds = [...batchIds];

    const { data: createdPlan, error: e } = await supabase
      .from('leo_payment_plans')
      .insert({
        name: name.trim(),
        description: description.trim(),
        price: Number(price),
        validity_days: validityDays,
        batch_ids: selectedBatchIds,
        is_active: true,
      })
      .select('id,name,validity_days,batch_ids,is_active')
      .single();

    setBusy(false);

    if (e) {
      setError(e.message);
      return;
    }

    if (!createdPlan) {
      setError('The plan was saved but Supabase did not return the saved plan. Refresh and verify it in Plans.');
      return;
    }

    if ((createdPlan.validity_days ?? null) !== validityDays) {
      setError(`Supabase saved ${createdPlan.validity_days ?? 'Lifetime'} instead of ${validityDays ?? 'Lifetime'} days. Check for a database trigger or column rule changing validity_days.`);
      await load();
      return;
    }

    const savedBatchIds = Array.isArray(createdPlan.batch_ids) ? createdPlan.batch_ids : [];
    if (selectedBatchIds.some(id => !savedBatchIds.includes(id))) {
      setError('The plan was saved, but Supabase changed its selected batch list. Check the batch_ids column configuration.');
      await load();
      return;
    }

    setName('');
    setDescription('');
    setPrice('');
    setDays('30');
    setLifetime(false);
    setBatchIds([]);
    setMessage('Plan created.');
    await load();
  };

  const togglePlan = async (plan: Plan) => {
    const { error: e } = await supabase
      .from('leo_payment_plans')
      .update({ is_active: !plan.is_active })
      .eq('id', plan.id);

    if (e) {
      setError(e.message);
    } else {
      setMessage(`Plan ${plan.is_active ? 'deactivated' : 'activated'}.`);
      await load();
    }
  };

  const deletePlan = async (plan: Plan) => {
    const confirmed = window.confirm(
      `Delete the plan "${plan.name}"? Purchase-request history will remain, but this action cannot be undone. Deletion is blocked while any student has active access to one of this plan's batches.`
    );
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setMessage('');

    if (!Array.isArray(plan.batch_ids) || plan.batch_ids.length === 0) {
      setBusy(false);
      setError('Cannot verify access because this plan has no valid batch list.');
      return;
    }

    const { data: accessRows, error: accessError } = await supabase
      .from('student_batch_access')
      .select('student_id,batch_id,expires_at')
      .in('batch_id', plan.batch_ids);

    if (accessError) {
      setBusy(false);
      setError(`Could not verify current student access: ${accessError.message}`);
      return;
    }

    const now = Date.now();
    const activeAccess = (accessRows || []).filter((row: any) =>
      !row.expires_at || new Date(row.expires_at).getTime() > now
    );

    if (activeAccess.length > 0) {
      const studentCount = new Set(activeAccess.map((row: any) => row.student_id)).size;
      const batchNames = [...new Set(activeAccess.map((row: any) =>
        batches.find(batch => batch.id === row.batch_id)?.title || row.batch_id
      ))].join(', ');

      setBusy(false);
      setError(`Cannot delete this plan: ${studentCount} student(s) currently have active access to included batch(es): ${batchNames}. Revoke or let that access expire first.`);
      return;
    }

    const { error: deleteError } = await supabase
      .from('leo_payment_plans')
      .delete()
      .eq('id', plan.id);

    setBusy(false);

    if (deleteError) {
      setError(`Could not delete plan: ${deleteError.message}`);
      return;
    }

    setMessage(`Plan "${plan.name}" deleted. Purchase-request history, if any, remains in the requests table.`);
    await load();
  };

  const approve = async (req: PurchaseRequest) => {
    const plan = plans.find(p => p.id === req.plan_id);
    if (!plan) {
      setError('The selected plan no longer exists.');
      return;
    }

    const expiresAt = plan.validity_days == null
      ? null
      : new Date(Date.now() + Number(plan.validity_days) * 86400000).toISOString();

    setBusy(true);
    setError('');

    for (const batchId of plan.batch_ids) {
      const { error: grantError } = await supabase.from('student_batch_access').upsert({
        student_id: req.student_id,
        batch_id: batchId,
        expires_at: expiresAt,
      }, { onConflict: 'student_id,batch_id' });

      if (grantError) {
        setBusy(false);
        setError(`Could not grant ${batchId}: ${grantError.message}`);
        return;
      }
    }

    const { error: updateError } = await supabase
      .from('leo_purchase_requests')
      .update({
        status: 'approved',
        reviewed_at: new Date().toISOString(),
        rejection_reason: null,
      })
      .eq('id', req.id);

    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setMessage(plan.validity_days == null
      ? `Approved ${req.profiles?.email || 'student'} with lifetime access to ${plan.batch_ids.length} batch(es).`
      : `Approved ${req.profiles?.email || 'student'} until ${new Date(expiresAt!).toLocaleString()}.`);

    await load();
  };

  const reject = async (req: PurchaseRequest) => {
    const reason = window.prompt('Enter the reason for rejecting this request:');
    if (reason === null) return;

    if (!reason.trim()) {
      setError('A rejection reason is required.');
      return;
    }

    setBusy(true);
    const { error: e } = await supabase
      .from('leo_purchase_requests')
      .update({
        status: 'rejected',
        rejection_reason: reason.trim(),
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', req.id);

    setBusy(false);

    if (e) {
      setError(e.message);
    } else {
      setMessage('Request rejected. The student will see your reason in the portal.');
      await load();
    }
  };

  const deleteRequest = async (req: PurchaseRequest) => {
    const confirmed = window.confirm(
      `Delete this ${req.status} request from ${req.profiles?.email || req.student_id}? This permanently removes the request and cannot be undone.`
    );
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setMessage('');

    try {
      // Returning the deleted row lets us distinguish a real deletion from
      // an RLS policy that silently affects zero rows.
      const { data: deletedRows, error: deleteError } = await supabase
        .from('leo_purchase_requests')
        .delete()
        .eq('id', req.id)
        .select('id');

      if (deleteError) {
        setError(`Could not delete request: ${deleteError.message}`);
        return;
      }

      if (!deletedRows || deletedRows.length === 0) {
        setError(
          'No request was deleted. Supabase RLS permissions may be blocking this deletion. An admin-only DELETE policy is required.'
        );
        return;
      }

      // Remove it immediately from the admin panel.
      setRequests(old => old.filter(item => item.id !== req.id));

      // Remove its uploaded screenshot as well, if the request has one.
      const { imagePath } = parseSubmissionDetails(req.giftcard_details || '');

      if (imagePath) {
        const storagePath = imagePath.replace(/^payment-screenshots\//, '');
        const { error: storageError } = await supabase
          .storage
          .from('payment-screenshots')
          .remove([storagePath]);

        if (storageError) {
          setSubmissionImageUrls(old => {
            const updated = { ...old };
            delete updated[req.id];
            return updated;
          });
          setMessage('Request deleted successfully, but its screenshot could not be removed from Storage.');
          return;
        }
      }

      setSubmissionImageUrls(old => {
        const updated = { ...old };
        delete updated[req.id];
        return updated;
      });

      setMessage('Purchase request deleted successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected deletion error.');
    } finally {
      setBusy(false);
    }
  };

  const validityLabel = (days: number | null | undefined) =>
    days == null ? 'Lifetime access' : `${days} days`;

  return <div className="space-y-6">
    {message && <p className="rounded-xl border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-300">{message}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-800 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}

    <section className={`${panel} space-y-4`}>
      <div>
        <h2 className="font-cinzel text-xl font-bold">Create payment plan</h2>
        <p className="mt-1 text-xs text-orange-100/50">Choose one batch for a single plan, or two/three batches for a combo offer.</p>
      </div>

      <input className={field} value={name} onChange={e => setName(e.target.value)} placeholder="Plan name (e.g. CDS 3 Months / Defence Combo)" />
      <textarea className={field} rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="Plan description / offer details" />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-orange-100/60">
          Price (INR)
          <input className={`${field} mt-1`} type="number" min="0" value={price} onChange={e => setPrice(e.target.value)} placeholder="Price in ₹" />
        </label>
        <label className="text-xs text-orange-100/60">
          Validity (days)
          <input className={`${field} mt-1 disabled:cursor-not-allowed disabled:opacity-40`} type="number" min="1" value={days} onChange={e => setDays(e.target.value)} disabled={lifetime} />
        </label>
      </div>

      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
        <input type="checkbox" checked={lifetime} onChange={e => setLifetime(e.target.checked)} className="h-4 w-4 accent-amber-400" />
        <span className="flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold text-amber-300"><InfinityIcon size={17}/> Lifetime Access</span>
          <span className="mt-0.5 block text-[11px] text-orange-100/50">No expiry date. The selected batches remain accessible until an admin revokes access.</span>
        </span>
      </label>

      <div>
        <p className="mb-2 text-xs font-semibold text-amber-300">Included batches ({batchIds.length}/3)</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {batches.filter(b => b.is_active).map(b => (
            <label key={b.id} className="flex items-center gap-2 rounded-lg border border-orange-950 p-3 text-sm">
              <input
                type="checkbox"
                checked={batchIds.includes(b.id)}
                disabled={!batchIds.includes(b.id) && batchIds.length >= 3}
                onChange={() => toggleBatch(b.id)}
              />
              {b.title}
            </label>
          ))}
        </div>
      </div>

      <button disabled={busy} onClick={() => void savePlan()} className="flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-[var(--leo-on-accent)] disabled:opacity-50">
        <Plus size={16}/> Create plan
      </button>
    </section>

    <section className={`${panel} space-y-3`}>
      <div className="flex items-center justify-between">
        <h2 className="font-cinzel text-xl font-bold">Plans</h2>
        <button disabled={busy} onClick={() => void load()} className="flex items-center gap-1 text-xs text-amber-300">
          <RefreshCw size={13}/> Refresh
        </button>
      </div>

      {plans.length === 0
        ? <p className="text-sm text-orange-100/50">No plans created yet.</p>
        : plans.map(p => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-950 p-3">
            <div>
              <p className="font-semibold">{p.name} · ₹{Number(p.price).toLocaleString('en-IN')}</p>
              <p className="mt-1 text-xs text-orange-100/50">{validityLabel(p.validity_days)} · {p.batch_ids.map(id => batches.find(b => b.id === id)?.title || id).join(' + ')}</p>
              <p className="text-[11px] text-orange-100/40">{p.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <button disabled={busy} onClick={() => void togglePlan(p)} className="rounded-lg border border-orange-800 px-3 py-2 text-xs">
                {p.is_active ? 'Deactivate' : 'Activate'}
              </button>
              <button disabled={busy} onClick={() => void deletePlan(p)} title="Delete plan" aria-label={`Delete ${p.name}`} className="flex items-center gap-1 rounded-lg border border-red-800 px-3 py-2 text-xs text-red-300 hover:bg-red-950/40">
                <Trash2 size={14}/> Delete
              </button>
            </div>
          </div>
        ))}
    </section>

    <section className={`${panel} space-y-3`}>
      <h2 className="font-cinzel text-xl font-bold">Gift-card requests</h2>

      {requests.length === 0
        ? <p className="text-sm text-orange-100/50">No requests received.</p>
        : requests.map(req => {
          const plan = plans.find(p => p.id === req.plan_id);
          const batch = batches.find(b => b.id === req.requested_batch_id);

          return (
            <article key={req.id} className="space-y-3 rounded-xl border border-orange-950 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{req.profiles?.full_name || 'Student'} · {req.profiles?.email || req.student_id}</p>
                  <p className="mt-1 text-xs text-orange-100/50">Requested batch: {batch?.title || req.requested_batch_id} · {new Date(req.created_at).toLocaleString()}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase ${req.status === 'approved' ? 'bg-emerald-900/50 text-emerald-300' : req.status === 'rejected' ? 'bg-red-900/50 text-red-300' : 'bg-amber-900/50 text-amber-300'}`}>
                  {req.status}
                </span>
              </div>

              <div className="rounded-lg bg-black/20 p-3 text-xs">
                <p className="font-semibold text-amber-300">{plan?.name || 'Plan unavailable'} · ₹{Number(plan?.price || 0).toLocaleString('en-IN')} · {validityLabel(plan?.validity_days)}</p>
                <p className="mt-1 text-orange-100/60">Plan batches: {(plan?.batch_ids || []).map(id => batches.find(b => b.id === id)?.title || id).join(' + ')}</p>

                <div className="mt-3 space-y-2">
                  <p className="font-semibold text-amber-300">Student submission</p>

                  {req.giftcard_number && (
                    <div className="grid grid-cols-[minmax(90px,auto)_1fr] gap-3">
                      <span className="text-orange-100/60">GIFTCARD_NUMBER:</span>
                      <span className="whitespace-pre-wrap break-words text-orange-50">{req.giftcard_number}</span>
                    </div>
                  )}

                  {req.giftcard_pin && (
                    <div className="grid grid-cols-[minmax(90px,auto)_1fr] gap-3">
                      <span className="text-orange-100/60">GIFTCARD_PIN:</span>
                      <span className="whitespace-pre-wrap break-words text-orange-50">{req.giftcard_pin}</span>
                    </div>
                  )}

                  {(() => {
                    const submission = parseSubmissionDetails(req.giftcard_details || '');

                    return <>
                      {submission.fields.map((item, index) => (
                        <div key={`${req.id}-${index}`} className="grid grid-cols-[minmax(90px,auto)_1fr] gap-3">
                          <span className="text-orange-100/60">{item.label}:</span>
                          <span className="whitespace-pre-wrap break-words text-orange-50">{item.value}</span>
                        </div>
                      ))}

                      {submission.imagePath && (
                        <div className="grid grid-cols-[minmax(90px,auto)_1fr] items-start gap-3">
                          <span className="text-orange-100/60">Image:</span>
                          {submissionImageUrls[req.id] ? (
                            <a href={submissionImageUrls[req.id]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-amber-300 underline underline-offset-2">
                              View image ↗
                            </a>
                          ) : (
                            <span className="text-orange-100/50">Image link unavailable. Check the private payment-screenshots bucket and its file path.</span>
                          )}
                        </div>
                      )}
                    </>;
                  })()}
                </div>
              </div>

              {req.status === 'rejected' && <p className="text-xs text-red-300">Rejection reason: {req.rejection_reason}</p>}

              <div className="flex flex-wrap gap-2">
                {req.status === 'pending' && <>
                  <button disabled={busy} onClick={() => void approve(req)} className="flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold">
                    <Check size={14}/> Grant access
                  </button>
                  <button disabled={busy} onClick={() => void reject(req)} className="flex items-center gap-1 rounded-lg border border-red-800 px-3 py-2 text-xs text-red-300">
                    <XCircle size={14}/> Reject
                  </button>
                </>}

                <button disabled={busy} onClick={() => void deleteRequest(req)} title="Delete request" aria-label={`Delete request from ${req.profiles?.email || req.student_id}`} className="flex items-center gap-1 rounded-lg border border-red-800 px-3 py-2 text-xs text-red-300 hover:bg-red-950/40 disabled:opacity-50">
                  <Trash2 size={14}/> Delete request
                </button>
              </div>
            </article>
          );
        })}
    </section>
  </div>;
}
