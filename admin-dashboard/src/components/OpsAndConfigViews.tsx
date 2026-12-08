import React, { useEffect, useState } from 'react';
import { formatGHS } from '@kaf/shared';
import { adminApi, getAdminApiUrl } from '../services/api';

function resolveUploadUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('/uploads/')) return `${getAdminApiUrl()}${url}`;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return null;
}

interface OpsProps {
  isAdmin: boolean;
  onRefreshGlobal: () => void;
  notify: (msg: string) => void;
}

export const VerificationsView: React.FC<OpsProps> = ({ isAdmin, onRefreshGlobal, notify }) => {
  const [items, setItems] = useState<any[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string } | null>(null);

  const load = async () => {
    const res = await adminApi<{ verifications: any[] }>('/api/v1/admin/verifications');
    setItems(res.verifications || []);
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (riderId: string, decision: 'APPROVED' | 'REJECTED' | 'SUSPENDED') => {
    try {
      const notes =
        notesMap[riderId]?.trim() ||
        (decision === 'APPROVED'
          ? 'Ghana Card, DVLA license, insurance, and motorbike verified by KAF Accra Admin.'
          : 'Document mismatch or incomplete registration. Please resubmit clear details.');
      await adminApi(`/api/v1/admin/verifications/${riderId}/decision`, {
        method: 'POST',
        body: { decision, notes },
      });
      notify(`Rider verification updated to ${decision}.`);
      load();
      onRefreshGlobal();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h2>Independent Motorbike Rider Verification Queue</h2>
          <p style={{ color: '#64748b', fontSize: 13 }}>
            Verify Ghana Card, DVLA A-Class License, Insurance, Roadworthy Certificate, and Bike Plates.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={load}>
          Refresh
        </button>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Rider</th>
              <th>Ghana Card & DVLA</th>
              <th>Owned Motorbike</th>
              <th>Insurance & Roadworthy</th>
              <th>Status</th>
              <th>Admin Decision</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.user_id}>
                <td>
                  <strong>{r.full_name}</strong>
                  <div style={{ fontSize: 12, color: '#64748b' }}>{r.phone}</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    MoMo: {r.momo_network || '-'} {r.momo_number || ''}
                  </div>
                </td>
                <td>
                  <div>Card: <strong>{r.ghana_card_number || 'Not submitted'}</strong></div>
                  <div>DVLA: <strong>{r.dvla_license_number || 'Not submitted'}</strong></div>
                  <div style={{ fontSize: 11, color: '#10b981' }}>
                    {r.helmet_verified ? '🪖 Spare helmet confirmed' : '⚠️ Helmet unconfirmed'}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {resolveUploadUrl(r.ghana_card_doc_url) && (
                      <button
                        className="btn btn-ghost"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() =>
                          setPreviewDoc({
                            title: `${r.full_name} — Ghana Card`,
                            url: resolveUploadUrl(r.ghana_card_doc_url)!,
                          })
                        }
                      >
                        🪪 Ghana Card
                      </button>
                    )}
                    {resolveUploadUrl(r.dvla_license_doc_url) && (
                      <button
                        className="btn btn-ghost"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() =>
                          setPreviewDoc({
                            title: `${r.full_name} — DVLA License`,
                            url: resolveUploadUrl(r.dvla_license_doc_url)!,
                          })
                        }
                      >
                        📄 DVLA
                      </button>
                    )}
                    {resolveUploadUrl(r.bike_photo_url) && (
                      <button
                        className="btn btn-ghost"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() =>
                          setPreviewDoc({
                            title: `${r.full_name} — Motorbike (${r.plate_number || 'Bike'})`,
                            url: resolveUploadUrl(r.bike_photo_url)!,
                          })
                        }
                      >
                        🏍️ Bike Photo
                      </button>
                    )}
                  </div>
                </td>
                <td>
                  {r.plate_number ? (
                    <>
                      <strong>{r.plate_number}</strong>
                      <div style={{ fontSize: 12 }}>
                        {r.make} {r.model} ({r.year})
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>Color: {r.color}</div>
                    </>
                  ) : (
                    <span className="pill pill-slate">No bike registered</span>
                  )}
                </td>
                <td>
                  <div style={{ fontSize: 12 }}>Ins: {r.insurance_policy_number || '-'} (exp {r.insurance_expiry || '-'})</div>
                  <div style={{ fontSize: 12 }}>RW: {r.roadworthy_cert_number || '-'} (exp {r.roadworthy_expiry || '-'})</div>
                </td>
                <td>
                  <span
                    className={`pill ${
                      r.verification_status === 'APPROVED'
                        ? 'pill-green'
                        : r.verification_status === 'PENDING'
                        ? 'pill-amber'
                        : 'pill-red'
                    }`}
                  >
                    {r.verification_status}
                  </span>
                  {r.verification_notes && (
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, maxWidth: 180 }}>
                      {r.verification_notes}
                    </div>
                  )}
                </td>
                <td>
                  {isAdmin ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 200 }}>
                      <input
                        className="input"
                        placeholder="Review note (required for audit)"
                        value={notesMap[r.user_id] || ''}
                        onChange={(e) => setNotesMap((m) => ({ ...m, [r.user_id]: e.target.value }))}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-green" onClick={() => decide(r.user_id, 'APPROVED')}>
                          Approve
                        </button>
                        <button className="btn btn-red" onClick={() => decide(r.user_id, 'REJECTED')}>
                          Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: 12, color: '#64748b' }}>Admin approval only</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {previewDoc && (
        <div
          onClick={() => setPreviewDoc(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 20,
              maxWidth: 620,
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong>{previewDoc.title}</strong>
              <button className="btn btn-ghost" onClick={() => setPreviewDoc(null)}>
                Close
              </button>
            </div>
            <img
              src={previewDoc.url}
              alt={previewDoc.title}
              style={{ width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 10, background: '#0f172a' }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const PaymentsPayoutsView: React.FC<OpsProps> = ({ isAdmin, onRefreshGlobal, notify }) => {
  const [payments, setPayments] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);

  const load = async () => {
    const [pRes, poRes] = await Promise.all([
      adminApi<{ payments: any[] }>('/api/v1/admin/payments'),
      adminApi<{ payouts: any[] }>('/api/v1/admin/payouts'),
    ]);
    setPayments(pRes.payments || []);
    setPayouts(poRes.payouts || []);
  };

  useEffect(() => {
    load();
  }, []);

  const processPayout = async (id: string, decision: 'PAID' | 'REJECTED') => {
    try {
      await adminApi(`/api/v1/admin/payouts/${id}/decision`, {
        method: 'POST',
        body: { decision, notes: decision === 'PAID' ? 'Disbursed via Paystack/MoMo' : 'Rejected by finance' },
      });
      notify(`Rider payout marked as ${decision}.`);
      load();
      onRefreshGlobal();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card">
        <h3 style={{ marginBottom: 12 }}>Rider Mobile Money Payout Requests ({payouts.length})</h3>
        {payouts.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: 13 }}>No rider payout requests yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Rider</th>
                <th>MoMo Account</th>
                <th>Amount (GH₵)</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((po) => (
                <tr key={po.id}>
                  <td>
                    <strong>{po.rider_name}</strong>
                    <div style={{ fontSize: 11, color: '#64748b' }}>{po.rider_phone}</div>
                  </td>
                  <td>
                    {po.momo_network} • {po.momo_number}
                  </td>
                  <td><strong>{formatGHS(po.amount_ghs)}</strong></td>
                  <td>
                    <span className={`pill ${po.status === 'PAID' ? 'pill-green' : po.status === 'PENDING' ? 'pill-amber' : 'pill-red'}`}>
                      {po.status}
                    </span>
                  </td>
                  <td>
                    {isAdmin && po.status === 'PENDING' ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-green" onClick={() => processPayout(po.id, 'PAID')}>
                          Mark Paid
                        </button>
                        <button className="btn btn-red" onClick={() => processPayout(po.id, 'REJECTED')}>
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: '#64748b' }}>{po.notes || '-'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 12 }}>Mobile Money & Cash Transactions ({payments.length})</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Trip</th>
                <th>Passenger / Rider</th>
                <th>Method</th>
                <th>Gross (GH₵)</th>
                <th>KAF Fee (15%)</th>
                <th>Rider Net (85%)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{p.reference}</td>
                  <td>
                    <strong>{p.booking_code}</strong> ({p.service_type})
                  </td>
                  <td>
                    <div>{p.payer_name}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>Rider: {p.rider_name || '-'}</div>
                  </td>
                  <td>
                    <span className="pill pill-blue">{p.method}</span>
                  </td>
                  <td><strong>{formatGHS(p.amount_ghs)}</strong></td>
                  <td>{formatGHS(p.platform_commission_ghs)}</td>
                  <td style={{ color: '#047857', fontWeight: 700 }}>{formatGHS(p.rider_net_ghs)}</td>
                  <td>
                    <span className={`pill ${p.status === 'PAID' ? 'pill-green' : p.status === 'FAILED' ? 'pill-red' : 'pill-amber'}`}>
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const UsersAndPricingView: React.FC<OpsProps> = ({ isAdmin, notify }) => {
  const [users, setUsers] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [editingRegion, setEditingRegion] = useState<any | null>(null);
  const [newCity, setNewCity] = useState({
    id: 'tamale-gh',
    name: 'Tamale (Northern)',
    country_code: 'GH',
    country_name: 'Ghana',
    currency_code: 'GHS',
    currency_symbol: 'GH₵',
    phone_prefix: '+233',
    center_lat: 9.4008,
    center_lng: -0.8393,
    base_fare: 6.5,
    per_km_rate: 2.8,
    per_min_rate: 0.45,
    min_fare: 10,
    parcel_surcharge: 4,
  });

  const load = async () => {
    const [uRes, rRes] = await Promise.all([
      adminApi<{ users: any[] }>('/api/v1/admin/users'),
      adminApi<{ regions: any[] }>('/api/v1/regions'),
    ]);
    setUsers(uRes.users || []);
    setRegions(rRes.regions || []);
    if (isAdmin) {
      const aRes = await adminApi<{ logs: any[] }>('/api/v1/admin/audit-logs');
      setAuditLogs(aRes.logs || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleUserStatus = async (u: any) => {
    const next = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await adminApi(`/api/v1/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: { status: next, reason: 'Admin compliance action' },
      });
      notify(`User ${u.full_name} is now ${next}.`);
      load();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  const updateSurge = async (region: any, nextSurge: number) => {
    try {
      await adminApi(`/api/v1/regions/${region.id}`, {
        method: 'PATCH',
        body: { surge_multiplier: nextSurge },
      });
      notify(`Updated ${region.name} surge multiplier to ${nextSurge}x.`);
      load();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  const saveRegionPricing = async () => {
    if (!editingRegion) return;
    try {
      await adminApi(`/api/v1/regions/${editingRegion.id}`, {
        method: 'PATCH',
        body: {
          base_fare: Number(editingRegion.base_fare),
          per_km_rate: Number(editingRegion.per_km_rate),
          per_min_rate: Number(editingRegion.per_min_rate),
          min_fare: Number(editingRegion.min_fare),
          parcel_surcharge: Number(editingRegion.parcel_surcharge),
          commission_rate: Number(editingRegion.commission_rate),
        },
      });
      notify(`Saved updated ${editingRegion.currency_code} pricing for ${editingRegion.name}!`);
      setEditingRegion(null);
      load();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  const addRegion = async () => {
    try {
      await adminApi('/api/v1/regions', { method: 'POST', body: newCity });
      notify(`Added new expansion region: ${newCity.name}!`);
      load();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card">
        <h3 style={{ marginBottom: 12 }}>Regions & Multi-Country Fare Pricing (GHS & Expansion Ready)</h3>
        <table>
          <thead>
            <tr>
              <th>Region</th>
              <th>Currency</th>
              <th>Base / Per-km / Min</th>
              <th>Parcel Fee</th>
              <th>Commission</th>
              <th>Surge</th>
            </tr>
          </thead>
          <tbody>
            {regions.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {r.country_name} ({r.id})
                  </div>
                </td>
                <td>
                  {r.currency_code} ({r.currency_symbol})
                </td>
                <td>
                  {r.currency_symbol} {Number(r.base_fare).toFixed(2)} + {Number(r.per_km_rate).toFixed(2)}/km (min{' '}
                  {Number(r.min_fare).toFixed(2)})
                </td>
                <td>
                  +{r.currency_symbol} {Number(r.parcel_surcharge).toFixed(2)}
                </td>
                <td>{Math.round(Number(r.commission_rate) * 100)}%</td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong>{Number(r.surge_multiplier).toFixed(2)}x</strong>
                    {isAdmin && (
                      <>
                        <button className="btn btn-ghost" onClick={() => updateSurge(r, 1.0)}>
                          1.0x
                        </button>
                        <button className="btn btn-gold" onClick={() => updateSurge(r, 1.25)}>
                          1.25x Peak
                        </button>
                        <button className="btn btn-dark" onClick={() => setEditingRegion({ ...r })}>
                          Edit Fares
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {isAdmin && editingRegion && (
          <div style={{ marginTop: 14, padding: 14, background: '#fffbeb', borderRadius: 12, border: '1px solid #fcd34d' }}>
            <strong style={{ display: 'block', marginBottom: 10 }}>
              Edit Live Fares — {editingRegion.name} ({editingRegion.currency_symbol})
            </strong>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ fontSize: 11, fontWeight: 700 }}>
                Base Fare
                <input
                  className="input"
                  style={{ width: 95 }}
                  type="number"
                  step="0.5"
                  value={editingRegion.base_fare}
                  onChange={(e) => setEditingRegion({ ...editingRegion, base_fare: e.target.value })}
                />
              </label>
              <label style={{ fontSize: 11, fontWeight: 700 }}>
                Per-km Rate
                <input
                  className="input"
                  style={{ width: 95 }}
                  type="number"
                  step="0.25"
                  value={editingRegion.per_km_rate}
                  onChange={(e) => setEditingRegion({ ...editingRegion, per_km_rate: e.target.value })}
                />
              </label>
              <label style={{ fontSize: 11, fontWeight: 700 }}>
                Min Fare
                <input
                  className="input"
                  style={{ width: 95 }}
                  type="number"
                  step="0.5"
                  value={editingRegion.min_fare}
                  onChange={(e) => setEditingRegion({ ...editingRegion, min_fare: e.target.value })}
                />
              </label>
              <label style={{ fontSize: 11, fontWeight: 700 }}>
                Parcel Fee
                <input
                  className="input"
                  style={{ width: 95 }}
                  type="number"
                  step="0.5"
                  value={editingRegion.parcel_surcharge}
                  onChange={(e) => setEditingRegion({ ...editingRegion, parcel_surcharge: e.target.value })}
                />
              </label>
              <label style={{ fontSize: 11, fontWeight: 700 }}>
                KAF Commission (0.15 = 15%)
                <input
                  className="input"
                  style={{ width: 120 }}
                  type="number"
                  step="0.01"
                  value={editingRegion.commission_rate}
                  onChange={(e) => setEditingRegion({ ...editingRegion, commission_rate: e.target.value })}
                />
              </label>
              <button className="btn btn-green" onClick={saveRegionPricing}>
                Save Fares
              </button>
              <button className="btn btn-ghost" onClick={() => setEditingRegion(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {isAdmin && (
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #e2e8f0', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong style={{ fontSize: 13 }}>Quick Add Expansion Region:</strong>
            <input
              className="input"
              style={{ width: 140 }}
              value={newCity.id}
              onChange={(e) => setNewCity({ ...newCity, id: e.target.value })}
              placeholder="slug e.g. lagos-ng"
            />
            <input
              className="input"
              style={{ width: 170 }}
              value={newCity.name}
              onChange={(e) => setNewCity({ ...newCity, name: e.target.value })}
              placeholder="City Name"
            />
            <input
              className="input"
              style={{ width: 80 }}
              value={newCity.currency_code}
              onChange={(e) => setNewCity({ ...newCity, currency_code: e.target.value })}
              placeholder="GHS"
            />
            <button className="btn btn-dark" onClick={addRegion}>
              + Launch City
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 12 }}>Platform Users ({users.length})</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Rating</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.full_name}</strong>
                    <div style={{ fontSize: 11, color: '#64748b' }}>{u.email || '-'}</div>
                  </td>
                  <td>{u.phone}</td>
                  <td>
                    <span className="pill pill-slate">{u.role}</span>
                  </td>
                  <td>★ {Number(u.rating_avg).toFixed(2)} ({u.rating_count})</td>
                  <td>
                    <span className={`pill ${u.status === 'ACTIVE' ? 'pill-green' : 'pill-red'}`}>{u.status}</span>
                  </td>
                  <td>
                    {isAdmin && u.role !== 'admin' ? (
                      <button
                        className={`btn ${u.status === 'ACTIVE' ? 'btn-red' : 'btn-green'}`}
                        onClick={() => toggleUserStatus(u)}
                      >
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                      </button>
                    ) : (
                      <span style={{ fontSize: 11, color: '#64748b' }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isAdmin && auditLogs.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Security & Compliance Audit Log (Latest {auditLogs.length})</h3>
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.slice(0, 15).map((l) => (
                <tr key={l.id}>
                  <td style={{ fontSize: 12 }}>{new Date(l.created_at).toLocaleString()}</td>
                  <td>{l.actor_name || 'System'} ({l.actor_role || '-'})</td>
                  <td><span className="pill pill-blue">{l.action}</span></td>
                  <td style={{ fontSize: 12 }}>{l.target_type} / {l.target_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
