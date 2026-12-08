import React, { useEffect, useState } from 'react';
import { adminApi } from '../services/api';

interface SafetySupportProps {
  onRefreshGlobal: () => void;
  notify: (msg: string) => void;
}

export const SosSafetyView: React.FC<SafetySupportProps> = ({ onRefreshGlobal, notify }) => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = async () => {
    const res = await adminApi<{ alerts: any[] }>('/api/v1/safety/sos');
    setAlerts(res.alerts || []);
  };

  useEffect(() => {
    load();
  }, []);

  const updateAlert = async (id: string, status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    try {
      await adminApi(`/api/v1/safety/sos/${id}`, {
        method: 'PATCH',
        body: {
          status,
          resolutionNotes:
            notes[id]?.trim() ||
            (status === 'ACKNOWLEDGED'
              ? 'Safety Officer contacted user and dispatched check.'
              : 'Incident verified safe and closed.'),
        },
      });
      notify(`SOS Alert marked ${status}.`);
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
          <h2>🚨 SOS Emergency & Safety Response Center</h2>
          <p style={{ color: '#64748b', fontSize: 13 }}>
            Ghana Police: <strong>191</strong> • National Ambulance: <strong>193</strong> • Fire Service:{' '}
            <strong>192</strong>
          </p>
        </div>
        <button className="btn btn-ghost" onClick={load}>
          Refresh Alerts
        </button>
      </div>

      {alerts.length === 0 ? (
        <p style={{ color: '#10b981', fontWeight: 700 }}>✅ All clear — no SOS alerts recorded.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Status</th>
              <th>User & Role</th>
              <th>Trip & Bike Plate</th>
              <th>Live GPS & Details</th>
              <th>Emergency Contact</th>
              <th>Response Action</th>
            </tr>
          </thead>
          <tbody>
            {alerts.map((a) => (
              <tr key={a.id} style={a.status === 'ACTIVE' ? { background: '#fef2f2' } : undefined}>
                <td>
                  <span
                    className={`pill ${
                      a.status === 'ACTIVE' ? 'pill-red' : a.status === 'ACKNOWLEDGED' ? 'pill-amber' : 'pill-green'
                    }`}
                  >
                    {a.status}
                  </span>
                </td>
                <td>
                  <strong>{a.user_name}</strong> ({a.user_role})
                  <div style={{ fontSize: 12 }}>{a.user_phone}</div>
                </td>
                <td>
                  <div>{a.booking_code || 'No active trip'}</div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>Bike: {a.bike_plate || 'N/A'}</div>
                </td>
                <td>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    📍 {Number(a.lat).toFixed(4)}, {Number(a.lng).toFixed(4)}
                  </div>
                  <div style={{ fontSize: 12 }}>{a.location_label}</div>
                  <div style={{ fontSize: 12, color: '#991b1b' }}>{a.description}</div>
                </td>
                <td>
                  {a.emergency_contact_name || 'None'}
                  <div style={{ fontSize: 12 }}>{a.emergency_contact_phone || ''}</div>
                </td>
                <td>
                  {a.status !== 'RESOLVED' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 200 }}>
                      <input
                        className="input"
                        placeholder="Response / resolution notes..."
                        value={notes[a.id] || ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        {a.status === 'ACTIVE' && (
                          <button className="btn btn-gold" onClick={() => updateAlert(a.id, 'ACKNOWLEDGED')}>
                            Acknowledge
                          </button>
                        )}
                        <button className="btn btn-green" onClick={() => updateAlert(a.id, 'RESOLVED')}>
                          Resolve
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      Resolved by {a.resolved_by_name}: {a.resolution_notes}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export const SupportDeskView: React.FC<SafetySupportProps> = ({ onRefreshGlobal, notify }) => {
  const [tickets, setTickets] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [replies, setReplies] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');

  const loadTickets = async () => {
    const res = await adminApi<{ tickets: any[] }>('/api/v1/support/tickets');
    setTickets(res.tickets || []);
  };

  const openTicket = async (id: string) => {
    const res = await adminApi<{ ticket: any; replies: any[] }>(`/api/v1/support/tickets/${id}`);
    setSelected(res.ticket);
    setReplies(res.replies || []);
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const sendReply = async () => {
    if (!selected || !replyText.trim()) return;
    await adminApi(`/api/v1/support/tickets/${selected.id}/replies`, {
      method: 'POST',
      body: { message: replyText.trim() },
    });
    setReplyText('');
    openTicket(selected.id);
    loadTickets();
    notify('Reply sent to user.');
  };

  const resolveTicket = async () => {
    if (!selected) return;
    await adminApi(`/api/v1/support/tickets/${selected.id}`, {
      method: 'PATCH',
      body: { status: 'RESOLVED', assignToMe: true },
    });
    notify(`Ticket ${selected.ticket_code} resolved.`);
    openTicket(selected.id);
    loadTickets();
    onRefreshGlobal();
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
          <h3>Customer Support Queue ({tickets.length})</h3>
          <button className="btn btn-ghost" onClick={loadTickets}>
            Refresh
          </button>
        </div>
        {tickets.map((t) => (
          <div
            key={t.id}
            onClick={() => openTicket(t.id)}
            style={{
              padding: 12,
              borderRadius: 12,
              border: selected?.id === t.id ? '2px solid #f59e0b' : '1px solid #e2e8f0',
              marginBottom: 8,
              cursor: 'pointer',
              background: selected?.id === t.id ? '#fffbeb' : '#fff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>
                {t.ticket_code} • {t.subject}
              </strong>
              <span className={`pill ${t.status === 'RESOLVED' ? 'pill-green' : 'pill-amber'}`}>{t.status}</span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              {t.user_name} ({t.user_role}) • {t.category} • Priority: {t.priority}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        {selected ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3>
                  {selected.ticket_code}: {selected.subject}
                </h3>
                <p style={{ fontSize: 12, color: '#64748b' }}>
                  Opened by {selected.user_name} ({selected.user_phone}) • Trip: {selected.booking_code || 'N/A'}
                </p>
              </div>
              {selected.status !== 'RESOLVED' && (
                <button className="btn btn-green" onClick={resolveTicket}>
                  Mark Resolved
                </button>
              )}
            </div>

            <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, fontSize: 13 }}>
              {selected.description}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
              {replies.map((r) => (
                <div
                  key={r.id}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    background: r.sender_role === 'admin' || r.sender_role === 'support' ? '#0f172a' : '#f1f5f9',
                    color: r.sender_role === 'admin' || r.sender_role === 'support' ? '#fff' : '#0f172a',
                  }}
                >
                  <div style={{ fontSize: 11, opacity: 0.75 }}>
                    {r.sender_name} ({r.sender_role})
                  </div>
                  <div style={{ fontSize: 13, marginTop: 2 }}>{r.message}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a helpful response to the passenger or rider..."
              />
              <button className="btn btn-gold" onClick={sendReply}>
                Send Reply
              </button>
            </div>
          </div>
        ) : (
          <p style={{ color: '#64748b' }}>Select a support ticket on the left to view details and reply.</p>
        )}
      </div>
    </div>
  );
};
