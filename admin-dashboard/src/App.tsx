import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bike,
  CreditCard,
  Headphones,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { formatGHS, PAYMENT_METHOD_META, UserSummary } from '@kaf/shared';
import { adminApi, connectAdminSocket, getAdminToken, setAdminToken } from './services/api';
import { LiveAccraMap } from './components/LiveAccraMap';
import { PaymentsPayoutsView, UsersAndPricingView, VerificationsView } from './components/OpsAndConfigViews';
import { SosSafetyView, SupportDeskView } from './components/SupportAndSafetyViews';

type NavKey = 'overview' | 'map' | 'verifications' | 'trips' | 'payments' | 'sos' | 'support' | 'config';

export default function App() {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [nav, setNav] = useState<NavKey>('overview');
  const [phone, setPhone] = useState('admin@kaf.gh');
  const [password, setPassword] = useState('KafPass123!');
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [liveMap, setLiveMap] = useState<{ riders: any[]; activeTrips: any[]; activeSos: any[] }>({
    riders: [],
    activeTrips: [],
    activeSos: [],
  });
  const [trips, setTrips] = useState<any[]>([]);
  const [tripFilter, setTripFilter] = useState<'ALL' | 'RIDE' | 'PARCEL'>('ALL');
  const [liveSosBanner, setLiveSosBanner] = useState<any | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const refreshData = async () => {
    try {
      const [ov, lm, tr] = await Promise.all([
        adminApi('/api/v1/admin/overview'),
        adminApi('/api/v1/admin/live-map'),
        adminApi('/api/v1/trips'),
      ]);
      setOverview(ov);
      setLiveMap(lm);
      setTrips(tr.trips || []);
      if (lm.activeSos?.length > 0) {
        setLiveSosBanner(lm.activeSos[0]);
      } else {
        setLiveSosBanner(null);
      }
    } catch {
      // ignore if logged out
    }
  };

  useEffect(() => {
    const token = getAdminToken();
    if (!token) return;
    adminApi<{ user: UserSummary }>('/api/v1/auth/me')
      .then((res) => {
        if (res.user.role === 'admin' || res.user.role === 'support') {
          setUser(res.user);
        } else {
          setAdminToken(null);
        }
      })
      .catch(() => setAdminToken(null));
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshData();
    const token = getAdminToken();
    if (!token) return;

    const socket = connectAdminSocket(token);
    socket.on('admin:sos_alert', (alert: any) => {
      setLiveSosBanner(alert);
      notify(`🚨 LIVE SOS ALERT from ${alert.user_name}!`);
      refreshData();
    });
    socket.on('admin:sos_updated', () => refreshData());
    socket.on('admin:trip_created', () => refreshData());
    socket.on('admin:trip_updated', () => refreshData());
    socket.on('admin:verification_submitted', () => {
      notify('New independent rider verification submitted!');
      refreshData();
    });
    socket.on('admin:rider_location', (loc: { riderId: string; lat: number; lng: number }) => {
      setLiveMap((prev) => ({
        ...prev,
        riders: prev.riders.map((r) =>
          r.user_id === loc.riderId ? { ...r, current_lat: loc.lat, current_lng: loc.lng, is_online: 1 } : r
        ),
      }));
    });

    return () => {
      socket.disconnect();
    };
  }, [user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await adminApi<{ token: string; user: UserSummary }>('/api/v1/auth/login', {
        method: 'POST',
        body: { phone, password },
      });
      if (res.user.role !== 'admin' && res.user.role !== 'support') {
        throw new Error('Only KAF Administrators and Customer Support Officers can sign in here.');
      }
      setAdminToken(res.token);
      setUser(res.user);
    } catch (err: any) {
      setAuthError(err.message);
    }
  };

  const handleLogout = () => {
    setAdminToken(null);
    setUser(null);
  };

  const handleCancelTrip = async (tripId: string) => {
    await adminApi(`/api/v1/trips/${tripId}/cancel`, {
      method: 'POST',
      body: { reason: `Cancelled by ${user?.role} operations` },
    });
    notify('Trip cancelled by Operations.');
    refreshData();
  };

  if (!user) {
    return (
      <div className="login-shell">
        <form className="login-card" onSubmit={handleLogin}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <div className="brand-mark">KAF</div>
            <div>
              <h1 style={{ fontSize: 20, fontWeight: 900 }}>KAF Command Center</h1>
              <p style={{ fontSize: 12, color: '#64748b' }}>Accra Operations & Customer Support</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 5 }}>
                Staff Email or Ghana Phone
              </label>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 5 }}>
                Password
              </label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {authError && <p style={{ color: '#dc2626', fontSize: 13, fontWeight: 700 }}>{authError}</p>}

            <button className="btn btn-gold" type="submit" style={{ justifyContent: 'center', padding: 12 }}>
              Sign In to Dashboard
            </button>

            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1, fontSize: 11, justifyContent: 'center' }}
                onClick={() => {
                  setPhone('admin@kaf.gh');
                  setPassword('KafPass123!');
                }}
              >
                Demo Admin
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1, fontSize: 11, justifyContent: 'center' }}
                onClick={() => {
                  setPhone('support@kaf.gh');
                  setPassword('KafPass123!');
                }}
              >
                Demo Support Officer
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  const isAdmin = user.role === 'admin';
  const kpis = overview?.kpis || {};
  const filteredTrips = tripFilter === 'ALL' ? trips : trips.filter((t) => t.service_type === tripFilter);
  const totalVol = Math.max(1, Number(kpis.momoVolumeGhs || 0) + Number(kpis.cashVolumeGhs || 0));
  const momoPct = Math.round((Number(kpis.momoVolumeGhs || 0) / totalVol) * 100);
  const cashPct = 100 - momoPct;

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">KAF</div>
          <div>
            <div style={{ fontWeight: 900, fontSize: 16 }}>KAF Accra Ops</div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              {isAdmin ? 'Administrator' : 'Customer Support'}
            </div>
          </div>
        </div>

        <nav style={{ flex: 1 }}>
          <button className={`nav-item ${nav === 'overview' ? 'active' : ''}`} onClick={() => setNav('overview')}>
            <span className="nav-left"><LayoutDashboard size={17} /> Overview & KPIs</span>
          </button>
          <button className={`nav-item ${nav === 'map' ? 'active' : ''}`} onClick={() => setNav('map')}>
            <span className="nav-left"><MapPin size={17} /> Live Accra Map</span>
            <span className="nav-badge amber">{kpis.onlineRiders ?? 0}</span>
          </button>
          <button className={`nav-item ${nav === 'verifications' ? 'active' : ''}`} onClick={() => setNav('verifications')}>
            <span className="nav-left"><ShieldCheck size={17} /> Rider Verification</span>
            {(kpis.pendingVerifications ?? 0) > 0 && (
              <span className="nav-badge amber">{kpis.pendingVerifications}</span>
            )}
          </button>
          <button className={`nav-item ${nav === 'trips' ? 'active' : ''}`} onClick={() => setNav('trips')}>
            <span className="nav-left"><Bike size={17} /> Trips & Parcels</span>
          </button>
          <button className={`nav-item ${nav === 'payments' ? 'active' : ''}`} onClick={() => setNav('payments')}>
            <span className="nav-left"><CreditCard size={17} /> Payments & MoMo</span>
          </button>
          <button className={`nav-item ${nav === 'sos' ? 'active' : ''}`} onClick={() => setNav('sos')}>
            <span className="nav-left"><AlertTriangle size={17} /> SOS Safety Center</span>
            {(kpis.activeSosAlerts ?? 0) > 0 && <span className="nav-badge">{kpis.activeSosAlerts}</span>}
          </button>
          <button className={`nav-item ${nav === 'support' ? 'active' : ''}`} onClick={() => setNav('support')}>
            <span className="nav-left"><Headphones size={17} /> Support Desk</span>
            {(kpis.openSupportTickets ?? 0) > 0 && (
              <span className="nav-badge amber">{kpis.openSupportTickets}</span>
            )}
          </button>
          <button className={`nav-item ${nav === 'config' ? 'active' : ''}`} onClick={() => setNav('config')}>
            <span className="nav-left"><Settings size={17} /> Users & GHS Pricing</span>
          </button>
        </nav>

        <div style={{ borderTop: '1px solid #1e293b', paddingTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>{user.full_name}</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 10 }}>{user.email || user.phone}</div>
          <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center' }} onClick={handleLogout}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        {liveSosBanner && (
          <div className="sos-flash">
            <span>
              🚨 ACTIVE SOS EMERGENCY: {liveSosBanner.user_name} ({liveSosBanner.user_phone}) —{' '}
              {liveSosBanner.location_label || 'Accra GPS'}
            </span>
            <button className="btn btn-dark" onClick={() => setNav('sos')}>
              Respond Immediately
            </button>
          </div>
        )}

        <header className="topbar">
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 900 }}>
              {nav === 'overview' && 'Accra Operations Overview'}
              {nav === 'map' && 'Live Accra Fleet & Dispatch Map'}
              {nav === 'verifications' && 'Independent Rider & Bike KYC'}
              {nav === 'trips' && 'Rides & Parcel Deliveries Monitor'}
              {nav === 'payments' && 'Ghana Cedis (GH₵) Payments & MoMo Payouts'}
              {nav === 'sos' && 'Emergency SOS Response'}
              {nav === 'support' && 'Customer Support Desk'}
              {nav === 'config' && 'Users, Expansion Regions & GHS Pricing'}
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {toast && <span className="pill pill-amber">{toast}</span>}
            <span className="pill pill-green">
              <Activity size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Live Accra Socket Connected
            </span>
            <button className="btn btn-ghost" onClick={refreshData}>
              Sync Now
            </button>
          </div>
        </header>

        <main className="content">
          {nav === 'overview' && (
            <>
              <div className="kpi-grid">
                <div className="card">
                  <div className="kpi-label">Gross Revenue (GH₵)</div>
                  <div className="kpi-value">{formatGHS(kpis.grossRevenueGhs)}</div>
                  <div className="kpi-sub">
                    KAF Commission (15%): <strong>{formatGHS(kpis.platformCommissionGhs)}</strong>
                  </div>
                </div>
                <div className="card">
                  <div className="kpi-label">Total Trips & Parcels</div>
                  <div className="kpi-value">{kpis.totalTrips ?? 0}</div>
                  <div className="kpi-sub">
                    Active: <strong>{kpis.activeTrips ?? 0}</strong> • Completed: {kpis.completedTrips ?? 0}
                  </div>
                </div>
                <div className="card">
                  <div className="kpi-label">Online Verified Riders</div>
                  <div className="kpi-value" style={{ color: '#10b981' }}>
                    {kpis.onlineRiders ?? 0} / {kpis.verifiedRiders ?? 0}
                  </div>
                  <div className="kpi-sub">Pending KYC: {kpis.pendingVerifications ?? 0}</div>
                </div>
                <div className="card">
                  <div className="kpi-label">Safety & Support</div>
                  <div className="kpi-value" style={{ color: (kpis.activeSosAlerts ?? 0) > 0 ? '#dc2626' : '#0f172a' }}>
                    {kpis.activeSosAlerts ?? 0} SOS
                  </div>
                  <div className="kpi-sub">Open Support Tickets: {kpis.openSupportTickets ?? 0}</div>
                </div>
              </div>

              <div className="grid-2" style={{ marginBottom: 20 }}>
                <div className="card">
                  <h3 style={{ marginBottom: 14 }}>Payment Channel Split (GH₵)</h3>
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <strong>Mobile Money & Digital</strong>
                      <span>
                        {formatGHS(kpis.momoVolumeGhs)} ({momoPct}%)
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${momoPct}%`, background: '#f59e0b' }} />
                    </div>
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <strong>Cash (Ghana Cedis)</strong>
                      <span>
                        {formatGHS(kpis.cashVolumeGhs)} ({cashPct}%)
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${cashPct}%`, background: '#10b981' }} />
                    </div>
                  </div>
                </div>

                <div className="card">
                  <h3 style={{ marginBottom: 14 }}>Service Mix (Passenger Rides vs Parcels)</h3>
                  {(overview?.serviceBreakdown || []).map((s: any) => (
                    <div
                      key={s.service_type}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '10px 0',
                        borderBottom: '1px solid #f1f5f9',
                      }}
                    >
                      <strong>{s.service_type === 'PARCEL' ? '📦 Parcel Deliveries' : '🏍️ Passenger Rides'}</strong>
                      <span>
                        {s.count} bookings • <strong>{formatGHS(s.total_ghs)}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <h3 style={{ marginBottom: 12 }}>Live Accra Fleet Snapshot</h3>
                <LiveAccraMap
                  riders={liveMap.riders}
                  activeTrips={liveMap.activeTrips}
                  activeSos={liveMap.activeSos}
                />
              </div>
            </>
          )}

          {nav === 'map' && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                <div>
                  <strong>Legend:</strong> 🟢 Available Bike • 🟠 Busy Rider • ⚫ Offline • 📦/P Active Pickup • 🚨 SOS
                </div>
                <span style={{ fontSize: 13, color: '#64748b' }}>
                  Tracking {liveMap.riders.length} registered bikes & {liveMap.activeTrips.length} live trips
                </span>
              </div>
              <LiveAccraMap
                riders={liveMap.riders}
                activeTrips={liveMap.activeTrips}
                activeSos={liveMap.activeSos}
              />
            </div>
          )}

          {nav === 'verifications' && (
            <VerificationsView isAdmin={isAdmin} onRefreshGlobal={refreshData} notify={notify} />
          )}

          {nav === 'trips' && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['ALL', 'RIDE', 'PARCEL'] as const).map((f) => (
                    <button
                      key={f}
                      className={`btn ${tripFilter === f ? 'btn-dark' : 'btn-ghost'}`}
                      onClick={() => setTripFilter(f)}
                    >
                      {f === 'ALL' ? 'All Bookings' : f === 'RIDE' ? '🏍️ Rides' : '📦 Parcels'}
                    </button>
                  ))}
                </div>
                <button className="btn btn-ghost" onClick={refreshData}>
                  Refresh
                </button>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Booking</th>
                      <th>Route (Accra)</th>
                      <th>Passenger / Rider</th>
                      <th>Fare (GH₵)</th>
                      <th>Payment</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTrips.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <strong>{t.booking_code}</strong>
                          <div style={{ fontSize: 11, color: '#d97706', fontWeight: 700 }}>{t.service_type}</div>
                          {t.parcel_delivery_pin && (
                            <div style={{ fontSize: 11, color: '#64748b' }}>PIN: {t.parcel_delivery_pin}</div>
                          )}
                        </td>
                        <td>
                          <div style={{ fontSize: 12 }}>🟢 {t.pickup_address}</div>
                          <div style={{ fontSize: 12 }}>🟠 {t.dropoff_address}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            {t.distance_km} km • ~{t.duration_min} min
                          </div>
                        </td>
                        <td>
                          <div>{t.passenger_name}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            Rider: {t.rider_name || 'Searching...'} ({t.bike_plate || '-'})
                          </div>
                        </td>
                        <td>
                          <strong>{formatGHS(t.total_fare_ghs)}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>Fee: {formatGHS(t.commission_ghs)}</div>
                        </td>
                        <td>
                          <div>{PAYMENT_METHOD_META[t.payment_method as keyof typeof PAYMENT_METHOD_META]?.shortLabel}</div>
                          <span className={`pill ${t.payment_status === 'PAID' ? 'pill-green' : 'pill-amber'}`}>
                            {t.payment_status}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`pill ${
                              t.status === 'COMPLETED'
                                ? 'pill-green'
                                : t.status === 'CANCELLED'
                                ? 'pill-red'
                                : 'pill-blue'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td>
                          {!['COMPLETED', 'CANCELLED'].includes(t.status) ? (
                            <button className="btn btn-red" onClick={() => handleCancelTrip(t.id)}>
                              Cancel
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {nav === 'payments' && (
            <PaymentsPayoutsView isAdmin={isAdmin} onRefreshGlobal={refreshData} notify={notify} />
          )}
          {nav === 'sos' && <SosSafetyView onRefreshGlobal={refreshData} notify={notify} />}
          {nav === 'support' && <SupportDeskView onRefreshGlobal={refreshData} notify={notify} />}
          {nav === 'config' && (
            <UsersAndPricingView isAdmin={isAdmin} onRefreshGlobal={refreshData} notify={notify} />
          )}
        </main>
      </div>
    </div>
  );
}
