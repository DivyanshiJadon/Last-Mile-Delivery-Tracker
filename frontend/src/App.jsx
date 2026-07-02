import React, { useState, useEffect } from 'react';
import { 
  Package, MapPin, User, Clock, Truck, AlertCircle, CheckCircle, 
  Settings, CreditCard, Plus, Navigation, Bell, LogOut, Calendar, 
  TrendingUp, X, ChevronRight, RefreshCw, Trash2
} from 'lucide-react';

const API_BASE = 'https://last-mile-delivery-tracker-production-1fb7.up.railway.app/api';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [currentUser, setCurrentUser] = useState(null);
  
  // Auth Form State
  const [isRegister, setIsRegister] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authRole, setAuthRole] = useState('customer');
  const [authCompany, setAuthCompany] = useState('');
  const [authError, setAuthError] = useState('');

  // App Global State
  const [orders, setOrders] = useState([]);
  const [zones, setZones] = useState([]);
  const [areas, setAreas] = useState([]);
  const [rateCards, setRateCards] = useState([]);
  const [agents, setAgents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedOrderHistory, setSelectedOrderHistory] = useState([]);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  // Active view tab states
  const [adminTab, setAdminTab] = useState('orders'); // orders, zones, ratecards, agents
  
  // Forms states
  // Customer Quote/Place Order
  const [quoteInput, setQuoteInput] = useState({
    pickupAreaId: '',
    dropAreaId: '',
    length: '',
    width: '',
    height: '',
    actualWeight: '',
    orderType: 'B2C',
    paymentType: 'Prepaid',
    pickupAddress: '',
    dropAddress: '',
    scheduledDate: new Date().toISOString().split('T')[0]
  });
  const [calculatedQuote, setCalculatedQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [orderCreateSuccess, setOrderCreateSuccess] = useState('');

  // Reschedule Form
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleError, setRescheduleError] = useState('');

  // Agent update status
  const [agentFailureReason, setAgentFailureReason] = useState('');
  const [agentStatusError, setAgentStatusError] = useState('');
  
  // Admin creations
  const [newZone, setNewZone] = useState({ name: '', description: '' });
  const [newArea, setNewArea] = useState({ name: '', latitude: '', longitude: '', zoneId: '' });
  const [newRateCard, setNewRateCard] = useState({
    name: '', type: 'B2C', isIntra: true, fromZoneId: '', toZoneId: '',
    baseWeight: '', baseRate: '', perKgRate: '', codSurcharge: '0'
  });
  const [adminOrderOnBehalf, setAdminOrderOnBehalf] = useState({ customerId: '' });

  // Agent location simulation
  const [agentProfile, setAgentProfile] = useState(null);

  // Auto-reload data intervals
  useEffect(() => {
    if (token) {
      fetchCurrentUser();
    }
  }, [token]);

  useEffect(() => {
    if (currentUser) {
      fetchData();
      const interval = setInterval(() => {
        fetchOrders();
        fetchNotifications();
        if (currentUser.role === 'admin') {
          fetchAgents();
        }
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [currentUser]);

  const fetchCurrentUser = async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentUser(data);
      } else {
        handleLogout();
      }
    } catch (err) {
      console.error(err);
      handleLogout();
    }
  };

  const fetchData = () => {
    fetchOrders();
    fetchZones();
    fetchAreas();
    fetchRateCards();
    fetchNotifications();
    if (currentUser?.role === 'admin') {
      fetchAgents();
    }
    if (currentUser?.role === 'agent') {
      fetchAgentProfile();
    }
  };

  const fetchOrders = async () => {
    try {
      const res = await fetch(`${API_BASE}/orders`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
        // Refresh selected order if it's active
        if (selectedOrder) {
          const updated = data.find(o => o.id === selectedOrder.id);
          if (updated) {
            setSelectedOrder(updated);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching orders:', err);
    }
  };

  const fetchZones = async () => {
    try {
      const res = await fetch(`${API_BASE}/zones`);
      if (res.ok) {
        const data = await res.json();
        setZones(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAreas = async () => {
    try {
      const res = await fetch(`${API_BASE}/areas`);
      if (res.ok) {
        const data = await res.json();
        setAreas(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRateCards = async () => {
    try {
      const res = await fetch(`${API_BASE}/rate-cards`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRateCards(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAgents = async () => {
    try {
      const res = await fetch(`${API_BASE}/agents`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAgents(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAgentProfile = async () => {
    try {
      const res = await fetch(`${API_BASE}/agent-profile`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAgentProfile(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchNotifications = async () => {
    try {
      const res = await fetch(`${API_BASE}/notifications`);
      if (res.ok) {
        const data = await res.json();
        setNotifications(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchOrderHistory = async (orderId) => {
    try {
      const res = await fetch(`${API_BASE}/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedOrder(data.order);
        setSelectedOrderHistory(data.history);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Auth Operations
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    const url = isRegister ? `${API_BASE}/auth/register` : `${API_BASE}/auth/login`;
    const payload = isRegister 
      ? { email: authEmail, password: authPassword, name: authName, phone: authPhone, role: authRole, companyName: authCompany }
      : { email: authEmail, password: authPassword };

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('token', data.token);
        setToken(data.token);
        setCurrentUser(data.user);
        // Reset forms
        setAuthEmail('');
        setAuthPassword('');
        setAuthName('');
        setAuthPhone('');
        setAuthCompany('');
      } else {
        setAuthError(data.error || 'Authentication failed');
      }
    } catch (err) {
      setAuthError('Server error connection failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken('');
    setCurrentUser(null);
    setOrders([]);
    setSelectedOrder(null);
    setSelectedOrderHistory([]);
  };


  // Quote Engine Lookup
  const calculateQuote = async (e) => {
    e?.preventDefault();
    setQuoteError('');
    setCalculatedQuote(null);

    const { pickupAreaId, dropAreaId, length, width, height, actualWeight, orderType, paymentType } = quoteInput;

    if (!pickupAreaId || !dropAreaId || !length || !width || !height || !actualWeight) {
      setQuoteError('Please fill out all pricing engine fields');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/orders/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupAreaId, dropAreaId, length, width, height, actualWeight, orderType, paymentType
        })
      });
      const data = await res.json();
      if (res.ok) {
        setCalculatedQuote(data);
      } else {
        setQuoteError(data.error || 'Failed to calculate quote');
      }
    } catch (err) {
      setQuoteError('Network error calculating quote');
    }
  };

  // Create Order
  const createOrder = async () => {
    setQuoteError('');
    setOrderCreateSuccess('');
    
    const payload = {
      ...quoteInput,
      customerId: currentUser.role === 'admin' ? adminOrderOnBehalf.customerId : undefined
    };

    try {
      const res = await fetch(`${API_BASE}/orders`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        setOrderCreateSuccess(`Order #${data.id} created successfully!`);
        // Reset quote input except type defaults
        setQuoteInput({
          pickupAreaId: '', dropAreaId: '', length: '', width: '', height: '', actualWeight: '',
          orderType: currentUser.role === 'customer' && currentUser.companyName ? 'B2B' : 'B2C',
          paymentType: 'Prepaid', pickupAddress: '', dropAddress: '', scheduledDate: new Date().toISOString().split('T')[0]
        });
        setCalculatedQuote(null);
        fetchOrders();
        fetchNotifications();
      } else {
        setQuoteError(data.error || 'Failed to create order');
      }
    } catch (err) {
      setQuoteError('Network error placing order');
    }
  };

  // Reschedule Order (Customer)
  const rescheduleOrder = async (e) => {
    e.preventDefault();
    setRescheduleError('');
    if (!rescheduleDate) {
      setRescheduleError('Please select a new date');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/orders/${selectedOrder.id}/reschedule`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ scheduledDate: rescheduleDate })
      });
      if (res.ok) {
        setRescheduleDate('');
        fetchOrderHistory(selectedOrder.id);
        fetchOrders();
        fetchNotifications();
      } else {
        const data = await res.json();
        setRescheduleError(data.error || 'Reschedule failed');
      }
    } catch (err) {
      setRescheduleError('Network error rescheduling');
    }
  };

  // Agent Status Updates (Agent portal)
  const updateOrderStatus = async (status, reason = '') => {
    setAgentStatusError('');
    try {
      const res = await fetch(`${API_BASE}/orders/${selectedOrder.id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status, failureReason: reason })
      });
      if (res.ok) {
        setAgentFailureReason('');
        fetchOrderHistory(selectedOrder.id);
        fetchOrders();
        fetchNotifications();
        if (currentUser.role === 'agent') {
          fetchAgentProfile(); // release busy state
        }
      } else {
        const data = await res.json();
        setAgentStatusError(data.error || 'Failed to update order status');
      }
    } catch (err) {
      setAgentStatusError('Network error updating status');
    }
  };

  // Agent location GPS simulation
  const simulateAgentStatus = async (status, areaName) => {
    const area = areas.find(a => a.name === areaName);
    if (!area) return;
    
    try {
      const res = await fetch(`${API_BASE}/agent-profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status,
          latitude: area.latitude,
          longitude: area.longitude,
          zoneId: area.zoneId
        })
      });
      if (res.ok) {
        fetchAgentProfile();
        if (currentUser.role === 'admin') {
          fetchAgents();
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Admin Agent Assignment (Manual / Auto)
  const assignAgent = async (mode, agentId = null) => {
    try {
      const res = await fetch(`${API_BASE}/orders/${selectedOrder.id}/assign`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ mode, agentId })
      });
      const data = await res.json();
      if (res.ok) {
        fetchOrderHistory(selectedOrder.id);
        fetchOrders();
        fetchAgents();
        fetchNotifications();
      } else {
        alert(data.error || 'Assignment failed');
      }
    } catch (err) {
      alert('Network error assigning agent');
    }
  };

  // Admin Config Create Operations
  const handleCreateZone = async (e) => {
    e.preventDefault();
    if (!newZone.name) return;
    try {
      const res = await fetch(`${API_BASE}/zones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(newZone)
      });
      if (res.ok) {
        setNewZone({ name: '', description: '' });
        fetchZones();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateArea = async (e) => {
    e.preventDefault();
    const { name, latitude, longitude, zoneId } = newArea;
    if (!name || !latitude || !longitude || !zoneId) return;
    try {
      const res = await fetch(`${API_BASE}/areas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name, latitude: parseFloat(latitude), longitude: parseFloat(longitude), zoneId: parseInt(zoneId) })
      });
      if (res.ok) {
        setNewArea({ name: '', latitude: '', longitude: '', zoneId: '' });
        fetchAreas();
        fetchZones();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateRateCard = async (e) => {
    e.preventDefault();
    const { name, type, isIntra, fromZoneId, toZoneId, baseWeight, baseRate, perKgRate, codSurcharge } = newRateCard;
    if (!name || !baseWeight || !baseRate || !perKgRate) return;
    try {
      const res = await fetch(`${API_BASE}/rate-cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name, type, isIntra: isIntra === 'true' || isIntra === true,
          fromZoneId: fromZoneId ? parseInt(fromZoneId) : null,
          toZoneId: toZoneId ? parseInt(toZoneId) : null,
          baseWeight: parseFloat(baseWeight),
          baseRate: parseFloat(baseRate),
          perKgRate: parseFloat(perKgRate),
          codSurcharge: parseFloat(codSurcharge || 0)
        })
      });
      if (res.ok) {
        setNewRateCard({ name: '', type: 'B2C', isIntra: true, fromZoneId: '', toZoneId: '', baseWeight: '', baseRate: '', perKgRate: '', codSurcharge: '0' });
        fetchRateCards();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteRateCard = async (id) => {
    if (!window.confirm('Delete this rate card?')) return;
    try {
      const res = await fetch(`${API_BASE}/rate-cards/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchRateCards();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearNotifications = async () => {
    try {
      await fetch(`${API_BASE}/notifications/clear`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  // Set default rates type based on customer profile B2B vs B2C
  useEffect(() => {
    if (currentUser?.role === 'customer') {
      const type = currentUser.companyName ? 'B2B' : 'B2C';
      setQuoteInput(prev => ({ ...prev, orderType: type }));
    }
  }, [currentUser]);

  // Auth Portal Render
  if (!token || !currentUser) {
    return (
      <div className="auth-shell">

        <div className="auth-container">
          <div className="card auth-card">
            <div className="logo mb-3" style={{ justifyContent: 'center' }}>
              <span>📦</span> Last-Mile-Delivery-Tracker
            </div>
            
            <h2 className="text-center mb-3">{isRegister ? 'Create Account' : 'Welcome Back'}</h2>

            {authError && <div className="badge status-failed mb-2" style={{ width: '100%', padding: '0.5rem' }}>{authError}</div>}

            <form onSubmit={handleAuth}>
              {isRegister && (
                <>
                  <div className="form-group">
                    <label className="form-label">Full Name</label>
                    <input type="text" className="form-control" placeholder="Jane Doe" required value={authName} onChange={e => setAuthName(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phone Number</label>
                    <input type="text" className="form-control" placeholder="+919876543210" required value={authPhone} onChange={e => setAuthPhone(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Role Type</label>
                    <select className="form-select" value={authRole} onChange={e => setAuthRole(e.target.value)}>
                      <option value="customer">Customer</option>
                      <option value="agent">Delivery Agent</option>
                    </select>
                  </div>
                  {authRole === 'customer' && (
                    <div className="form-group">
                      <label className="form-label">Company Name (Optional - for B2B rates)</label>
                      <input type="text" className="form-control" placeholder="Acme Corp" value={authCompany} onChange={e => setAuthCompany(e.target.value)} />
                    </div>
                  )}
                </>
              )}

              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input type="email" className="form-control" placeholder="name@company.com" required value={authEmail} onChange={e => setAuthEmail(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Password</label>
                <input type="password" className="form-control" placeholder="••••••••" required value={authPassword} onChange={e => setAuthPassword(e.target.value)} />
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }}>
                {isRegister ? 'Sign Up' : 'Sign In'}
              </button>
            </form>

            <div className="text-center mt-3" style={{ fontSize: '0.875rem' }}>
              {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
              <span className="text-success" style={{ cursor: 'pointer', fontWeight: 600 }} onClick={() => setIsRegister(!isRegister)}>
                {isRegister ? 'Sign In here' : 'Register here'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Dashboard Shell Render
  return (
    <div className="app-shell">

      <header className="app-header">
        <div className="logo">
          <span>📦</span>Last-Mile-Delivery-Tracker
        </div>
        <div className="nav-controls">
          <div className="user-badge">
            <User size={16} />
            <span>{currentUser.name}</span>
            <span className={`role-tag role-${currentUser.role}`}>
              {currentUser.companyName ? 'B2B' : currentUser.role}
            </span>
          </div>
          <button className="btn btn-secondary btn-icon" onClick={handleLogout} title="Sign Out">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <main>
        {/* ======================================================== */}
        {/* ADMIN DASHBOARD */}
        {/* ======================================================== */}
        {currentUser.role === 'admin' && (
          <div className="dashboard-grid">
            <div className="col-sidebar">
              <div className="card mb-3">
                <h3 className="section-title"><Settings size={18} /> Admin Control</h3>
                <div className="tabs-header" style={{ flexDirection: 'column', gap: '0.25rem' }}>
                  <button className={`tab-btn ${adminTab === 'orders' ? 'active' : ''}`} style={{ textAlign: 'left' }} onClick={() => setAdminTab('orders')}>All Shipments</button>
                  <button className={`tab-btn ${adminTab === 'zones' ? 'active' : ''}`} style={{ textAlign: 'left' }} onClick={() => setAdminTab('zones')}>Zone & Area Maps</button>
                  <button className={`tab-btn ${adminTab === 'ratecards' ? 'active' : ''}`} style={{ textAlign: 'left' }} onClick={() => setAdminTab('ratecards')}>Rate Configurations</button>
                  <button className={`tab-btn ${adminTab === 'agents' ? 'active' : ''}`} style={{ textAlign: 'left' }} onClick={() => setAdminTab('agents')}>Delivery Fleet Status</button>
                </div>
              </div>

              {/* Order Creation on Behalf of Customer (Admin Specific Feature) */}
              {adminTab === 'orders' && (
                <div className="card">
                  <h3 className="section-title"><Plus size={18} /> Dispatch Order</h3>
                  <div className="form-group">
                    <label className="form-label">For Customer Account</label>
                    <select className="form-select" value={adminOrderOnBehalf.customerId} onChange={e => {
                      setAdminOrderOnBehalf({ customerId: e.target.value });
                      // Detect if customer is B2B (has companyName) or B2C
                      const selectedUser = [
                        { id: 2, name: 'B2B Manager', companyName: 'Acme' }, // seeded ids
                        { id: 3, name: 'John Doe', companyName: null }
                      ].find(u => u.id === parseInt(e.target.value));
                      
                      setQuoteInput(prev => ({
                        ...prev,
                        orderType: e.target.value === '2' ? 'B2B' : 'B2C'
                      }));
                    }}>
                      <option value="">-- Select Customer Account --</option>
                      <option value="2">Logistics Manager (B2B - Acme Corp)</option>
                      <option value="3">John Doe (B2C Customer)</option>
                    </select>
                  </div>
                  
                  {adminOrderOnBehalf.customerId && (
                    <form onSubmit={calculateQuote}>
                      <div className="form-group">
                        <label className="form-label">Pickup Area</label>
                        <select className="form-select" value={quoteInput.pickupAreaId} onChange={e => setQuoteInput({...quoteInput, pickupAreaId: e.target.value})}>
                          <option value="">Select Area</option>
                          {areas.map(a => <option key={a.id} value={a.id}>{a.name} ({a.zone?.name})</option>)}
                        </select>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Pickup Detailed Address</label>
                        <input type="text" className="form-control" placeholder="100ft Rd, Indiranagar" value={quoteInput.pickupAddress} onChange={e => setQuoteInput({...quoteInput, pickupAddress: e.target.value})} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Drop Area</label>
                        <select className="form-select" value={quoteInput.dropAreaId} onChange={e => setQuoteInput({...quoteInput, dropAreaId: e.target.value})}>
                          <option value="">Select Area</option>
                          {areas.map(a => <option key={a.id} value={a.id}>{a.name} ({a.zone?.name})</option>)}
                        </select>
                        
                      </div>
                      <div className="form-group">
                        <label className="form-label">Drop Detailed Address</label>
                        <input type="text" className="form-control" placeholder="Outer Ring Rd, HSR" value={quoteInput.dropAddress} onChange={e => setQuoteInput({...quoteInput, dropAddress: e.target.value})} />
                      </div>
                      
                      <div className="form-grid">
                        <div className="form-group">
                          <label className="form-label">L x B x H (cm)</label>
                          <div style={{ display: 'flex', gap: '0.25rem' }}>
                            <input type="number" className="form-control" placeholder="L" value={quoteInput.length} onChange={e => setQuoteInput({...quoteInput, length: e.target.value})} />
                            <input type="number" className="form-control" placeholder="B" value={quoteInput.width} onChange={e => setQuoteInput({...quoteInput, width: e.target.value})} />
                            <input type="number" className="form-control" placeholder="H" value={quoteInput.height} onChange={e => setQuoteInput({...quoteInput, height: e.target.value})} />
                          </div>
                        </div>
                        <div className="form-group">
                          <label className="form-label">Weight (kg)</label>
                          <input type="number" step="0.1" className="form-control" placeholder="1.5" value={quoteInput.actualWeight} onChange={e => setQuoteInput({...quoteInput, actualWeight: e.target.value})} />
                        </div>
                      </div>

                      <div className="form-grid">
                        <div className="form-group">
                          <label className="form-label">Payment Mode</label>
                          <select className="form-select" value={quoteInput.paymentType} onChange={e => setQuoteInput({...quoteInput, paymentType: e.target.value})}>
                            <option value="Prepaid">Prepaid</option>
                            <option value="COD">COD Surcharge</option>
                          </select>
                        </div>
                        <div className="form-group">
                          <label className="form-label">Schedule Date</label>
                          <input type="date" className="form-control" value={quoteInput.scheduledDate} onChange={e => setQuoteInput({...quoteInput, scheduledDate: e.target.value})} />
                        </div>
                      </div>

                      {quoteError && <div className="badge status-failed mb-2" style={{ width: '100%' }}>{quoteError}</div>}
                      {orderCreateSuccess && <div className="badge status-delivered mb-2" style={{ width: '100%' }}>{orderCreateSuccess}</div>}

                      <button type="submit" className="btn btn-secondary" style={{ width: '100%', marginBottom: '0.5rem' }}>Calculate Pricing</button>
                      
                      {calculatedQuote && (
                        <div className="quote-box mb-2">
                          <div className="quote-row"><span>Chargeable Weight:</span> <strong>{calculatedQuote.chargeableWeight} kg</strong></div>
                          <div className="quote-row"><span>Volumetric Weight:</span> <span>{calculatedQuote.volumetricWeight} kg</span></div>
                          <div className="quote-row"><span>Zones Detected:</span> <span>{calculatedQuote.pickupZone} ➔ {calculatedQuote.dropZone}</span></div>
                          <div className="quote-row"><span>COD Surcharge:</span> <span>Rs. {calculatedQuote.codCharge}</span></div>
                          <div className="quote-row quote-total"><span>Total Charge:</span> <strong>Rs. {calculatedQuote.totalCharge}</strong></div>
                          
                          <button type="button" className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }} onClick={createOrder}>Place Order on Behalf</button>
                        </div>
                      )}
                    </form>
                  )}
                </div>
              )}
            </div>

            <div className="col-main">
              {/* ADMIN VIEW: SHIPMENTS LIST */}
              {adminTab === 'orders' && (
                <div className="card mb-3">
                  <div className="flex-between mb-2">
                    <h2 className="section-title"><Package size={20} /> Operations Console ({orders.length})</h2>
                    <button className="btn btn-secondary btn-icon" onClick={fetchOrders}><RefreshCw size={16} /></button>
                  </div>
                  
                  <div className="orders-table-container">
                    <table className="orders-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Customer</th>
                          <th>Route</th>
                          <th>Details</th>
                          <th>Assigned Agent</th>
                          <th>Status</th>
                          <th>Override</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.length === 0 ? (
                          <tr><td colSpan="7" className="empty-state">No shipments registered in system.</td></tr>
                        ) : (
                          orders.map(o => (
                            <tr key={o.id} style={{ cursor: 'pointer', background: selectedOrder?.id === o.id ? 'rgba(255, 255, 255, 0.05)' : '' }} onClick={() => fetchOrderHistory(o.id)}>
                              <td><strong>#{o.id}</strong></td>
                              <td>
                                <div>{o.customer?.name}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{o.orderType}</div>
                              </td>
                              <td>
                                <div>{o.pickupArea?.name} ➔ {o.dropArea?.name}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{o.pickupArea?.zone?.name} to {o.dropArea?.zone?.name}</div>
                              </td>
                              <td>
                                <div>Rs. {o.totalCharge}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{o.chargeableWeight}kg ({o.paymentType})</div>
                              </td>
                              <td>
                                {o.agent ? (
                                  <div className="text-success" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <Truck size={14} /> {o.agent.name}
                                  </div>
                                ) : (
                                  <span className="text-danger">Unassigned</span>
                                )}
                              </td>
                              <td>
                                <span className={`badge status-${o.status.toLowerCase().replace(' ', '')}`}>{o.status}</span>
                              </td>
                              <td>
                                <select className="form-select" style={{ padding: '0.25rem 0.5rem', width: 'auto', fontSize: '0.8rem' }} 
                                  value={o.status} 
                                  onClick={e => e.stopPropagation()} 
                                  onChange={async (e) => {
                                    const nextStatus = e.target.value;
                                    let reason = '';
                                    if (nextStatus === 'Failed') {
                                      reason = window.prompt('Enter failure reason:');
                                      if (!reason) return;
                                    }
                                    try {
                                      const res = await fetch(`${API_BASE}/orders/${o.id}/status`, {
                                        method: 'PUT',
                                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                        body: JSON.stringify({ status: nextStatus, failureReason: reason })
                                      });
                                      if (res.ok) {
                                        fetchOrders();
                                      } else {
                                        const errData = await res.json();
                                        alert(errData.error);
                                      }
                                    } catch (err) {
                                      console.error(err);
                                    }
                                  }}
                                >
                                  <option value="Created">Created</option>
                                  <option value="Assigned">Assigned</option>
                                  <option value="Picked Up">Picked Up</option>
                                  <option value="In Transit">In Transit</option>
                                  <option value="Out for Delivery">Out for Delivery</option>
                                  <option value="Delivered">Delivered</option>
                                  <option value="Failed">Failed</option>
                                </select>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ADMIN VIEW: ZONES & AREAS */}
              {adminTab === 'zones' && (
                <div className="card">
                  <h2 className="section-title"><MapPin size={20} /> Zone & Area Logistics Setup</h2>
                  
                  <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <h4>Mapped System Zones ({zones.length})</h4>
                      <div className="mt-2" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {zones.map(z => (
                          <div key={z.id} className="user-badge" style={{ display: 'block', borderRadius: '8px', padding: '1rem' }}>
                            <strong>{z.name}</strong> - {z.description || 'No description'}
                            <div className="mt-1" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                              {z.areas?.map(a => (
                                <span key={a.id} className="badge status-draft" style={{ textTransform: 'none' }}>
                                  {a.name} ({a.latitude}, {a.longitude})
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      <form onSubmit={handleCreateZone} className="mt-3">
                        <h5>Add New Zone</h5>
                        <div className="form-group mt-1">
                          <input type="text" className="form-control" placeholder="Zone Name (e.g. Zone C)" required value={newZone.name} onChange={e => setNewZone({...newZone, name: e.target.value})} />
                        </div>
                        <div className="form-group">
                          <input type="text" className="form-control" placeholder="Zone Description" value={newZone.description} onChange={e => setNewZone({...newZone, description: e.target.value})} />
                        </div>
                        <button type="submit" className="btn btn-secondary btn-icon" style={{ width: '100%' }}><Plus size={16} /> Add Zone</button>
                      </form>
                    </div>

                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <h4>Add Area to Zone</h4>
                      <form onSubmit={handleCreateArea} className="mt-2">
                        <div className="form-group">
                          <label className="form-label">Area Name</label>
                          <input type="text" className="form-control" placeholder="Whitefield" required value={newArea.name} onChange={e => setNewArea({...newArea, name: e.target.value})} />
                        </div>
                        <div className="form-grid">
                          <div className="form-group">
                            <label className="form-label">Latitude</label>
                            <input type="number" step="0.000001" className="form-control" placeholder="12.9698" required value={newArea.latitude} onChange={e => setNewArea({...newArea, latitude: e.target.value})} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">Longitude</label>
                            <input type="number" step="0.000001" className="form-control" placeholder="77.7499" required value={newArea.longitude} onChange={e => setNewArea({...newArea, longitude: e.target.value})} />
                          </div>
                        </div>
                        <div className="form-group">
                          <label className="form-label">Map to Zone</label>
                          <select className="form-select" required value={newArea.zoneId} onChange={e => setNewArea({...newArea, zoneId: e.target.value})}>
                            <option value="">Select Zone</option>
                            {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
                          </select>
                        </div>
                        <button type="submit" className="btn btn-secondary btn-icon" style={{ width: '100%' }}><Plus size={16} /> Add Area Location</button>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {/* ADMIN VIEW: RATE CARDS */}
              {adminTab === 'ratecards' && (
                <div className="card">
                  <h2 className="section-title"><TrendingUp size={20} /> Rate Card Configurator</h2>
                  <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '320px' }}>
                      <h4>Active Rate Matrix ({rateCards.length})</h4>
                      <div className="orders-table-container mt-2">
                        <table className="orders-table" style={{ fontSize: '0.85rem' }}>
                          <thead>
                            <tr>
                              <th>Card Details</th>
                              <th>Base Wt</th>
                              <th>Base Rs</th>
                              <th>Per Kg Rs</th>
                              <th>COD Surcharge</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rateCards.map(r => (
                              <tr key={r.id}>
                                <td>
                                  <strong>{r.name}</strong>
                                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                    {r.type} | {r.isIntra ? 'Intra-Zone' : `Inter-Zone: ${r.fromZone?.name}➔${r.toZone?.name}`}
                                  </div>
                                </td>
                                <td>{r.baseWeight} kg</td>
                                <td>Rs. {r.baseRate}</td>
                                <td>Rs. {r.perKgRate}/kg</td>
                                <td>Rs. {r.codSurcharge}</td>
                                <td>
                                  <button className="btn btn-danger btn-icon" style={{ padding: '0.25rem' }} onClick={() => handleDeleteRateCard(r.id)}><Trash2 size={12} /></button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <h4>Configure New Rate Card</h4>
                      <form onSubmit={handleCreateRateCard} className="mt-2">
                        <div className="form-group">
                          <label className="form-label">Rate Card Label</label>
                          <input type="text" className="form-control" placeholder="B2C Intra Express" required value={newRateCard.name} onChange={e => setNewRateCard({...newRateCard, name: e.target.value})} />
                        </div>
                        <div className="form-grid">
                          <div className="form-group">
                            <label className="form-label">Customer Profile</label>
                            <select className="form-select" value={newRateCard.type} onChange={e => setNewRateCard({...newRateCard, type: e.target.value})}>
                              <option value="B2C">B2C</option>
                              <option value="B2B">B2B</option>
                            </select>
                          </div>
                          <div className="form-group">
                            <label className="form-label">Zone Bound Type</label>
                            <select className="form-select" value={newRateCard.isIntra} onChange={e => setNewRateCard({...newRateCard, isIntra: e.target.value})}>
                              <option value="true">Intra-Zone (Same Zone)</option>
                              <option value="false">Inter-Zone (Different Zones)</option>
                            </select>
                          </div>
                        </div>

                        {newRateCard.isIntra === 'false' && (
                          <div className="form-grid">
                            <div className="form-group">
                              <label className="form-label">From Zone</label>
                              <select className="form-select" required value={newRateCard.fromZoneId} onChange={e => setNewRateCard({...newRateCard, fromZoneId: e.target.value})}>
                                <option value="">Select Zone</option>
                                {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
                              </select>
                            </div>
                            <div className="form-group">
                              <label className="form-label">To Zone</label>
                              <select className="form-select" required value={newRateCard.toZoneId} onChange={e => setNewRateCard({...newRateCard, toZoneId: e.target.value})}>
                                <option value="">Select Zone</option>
                                {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
                              </select>
                            </div>
                          </div>
                        )}

                        <div className="form-grid">
                          <div className="form-group">
                            <label className="form-label">Base Weight (kg)</label>
                            <input type="number" step="0.1" className="form-control" placeholder="2.0" required value={newRateCard.baseWeight} onChange={e => setNewRateCard({...newRateCard, baseWeight: e.target.value})} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">Base Flat Charge</label>
                            <input type="number" className="form-control" placeholder="50" required value={newRateCard.baseRate} onChange={e => setNewRateCard({...newRateCard, baseRate: e.target.value})} />
                          </div>
                        </div>

                        <div className="form-grid">
                          <div className="form-group">
                            <label className="form-label">Per kg Extra Charge</label>
                            <input type="number" className="form-control" placeholder="15" required value={newRateCard.perKgRate} onChange={e => setNewRateCard({...newRateCard, perKgRate: e.target.value})} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">COD Surcharge Fee</label>
                            <input type="number" className="form-control" placeholder="20" value={newRateCard.codSurcharge} onChange={e => setNewRateCard({...newRateCard, codSurcharge: e.target.value})} />
                          </div>
                        </div>

                        <button type="submit" className="btn btn-secondary btn-icon" style={{ width: '100%' }}><Plus size={16} /> Save Rate Card</button>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {/* ADMIN VIEW: AGENTS FLEET */}
              {adminTab === 'agents' && (
                <div className="card">
                  <h2 className="section-title"><Truck size={20} /> Delivery Agent Fleet</h2>
                  <div className="orders-table-container">
                    <table className="orders-table">
                      <thead>
                        <tr>
                          <th>Agent Details</th>
                          <th>Status</th>
                          <th>Zone</th>
                          <th>Coordinates</th>
                          <th>Simulate Shift Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {agents.map(a => (
                          <tr key={a.id}>
                            <td>
                              <strong>{a.user?.name}</strong>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{a.user?.email} | {a.user?.phone}</div>
                            </td>
                            <td>
                              <span className={`badge status-${a.status === 'available' ? 'delivered' : a.status === 'busy' ? 'assigned' : 'draft'}`}>
                                {a.status}
                              </span>
                            </td>
                            <td>{a.currentZone?.name || 'Unknown'}</td>
                            <td>Lat: {a.currentLatitude.toFixed(4)}, Lng: {a.currentLongitude.toFixed(4)}</td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.25rem' }}>
                                <button className="btn btn-secondary" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }} 
                                  onClick={() => {
                                    // Make request to simulate
                                    fetch(`${API_BASE}/agent-profile`, {
                                      method: 'PUT',
                                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                      body: JSON.stringify({ userId: a.user.id, status: 'available' }) // back to available
                                    }).then(() => fetchAgents());
                                  }}>Available</button>
                                <button className="btn btn-secondary" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                                  onClick={() => {
                                    fetch(`${API_BASE}/agent-profile`, {
                                      method: 'PUT',
                                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                      body: JSON.stringify({ userId: a.user.id, status: 'offline' })
                                    }).then(() => fetchAgents());
                                  }}>Offline</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ADMIN SUB-VIEW: DETAIL PANEL FOR SELECTED ORDER */}
              {selectedOrder && (
                <div className="card mt-3">
                  <div className="flex-between">
                    <h3 className="section-title">Timeline for Order #{selectedOrder.id}</h3>
                    <button className="btn btn-secondary btn-icon" onClick={() => setSelectedOrder(null)}><X size={16} /></button>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <p><strong>Pickup Address:</strong> {selectedOrder.pickupAddress} ({selectedOrder.pickupArea?.name})</p>
                      <p><strong>Drop Address:</strong> {selectedOrder.dropAddress} ({selectedOrder.dropArea?.name})</p>
                      <p><strong>Charge Breakdown:</strong> Base Rs. {selectedOrder.baseCharge} + COD Rs. {selectedOrder.codCharge} = <strong>Rs. {selectedOrder.totalCharge}</strong></p>
                      <p><strong>Weight Charged:</strong> {selectedOrder.chargeableWeight} kg (Actual: {selectedOrder.actualWeight}kg, Volumetric: {selectedOrder.volumetricWeight}kg)</p>
                      <p><strong>Assigned Agent:</strong> {selectedOrder.agent?.name || 'Unassigned'}</p>
                      
                      {/* Assignment Controller */}
                      {selectedOrder.status === 'Created' && (
                        <div className="mt-2" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                          <h5>Assign Delivery Driver</h5>
                          <div className="mt-1" style={{ display: 'flex', gap: '0.5rem' }}>
                            <button className="btn btn-primary" onClick={() => assignAgent('auto')}>Auto-Assign Closest</button>
                            <select className="form-select" style={{ width: 'auto' }} onChange={(e) => {
                              if (e.target.value) assignAgent('manual', parseInt(e.target.value));
                            }}>
                              <option value="">Manual Agent...</option>
                              {agents.filter(a => a.status === 'available').map(a => (
                                <option key={a.id} value={a.userId}>{a.user?.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <h5>Immutable Tracking History</h5>
                      <div className="timeline">
                        {selectedOrderHistory.map((h, i) => (
                          <div key={h.id} className={`timeline-item completed ${h.toStatus === 'Failed' ? 'failed-node' : ''}`}>
                            <div className="timeline-dot"></div>
                            <div className="timeline-content">
                              <div className="timeline-title">{h.toStatus}</div>
                              <div style={{ fontSize: '0.85rem' }}>{h.remarks}</div>
                              <div className="timeline-meta">
                                <span>Actor: {h.actor?.name} ({h.actor?.role})</span>
                                <span>{new Date(h.timestamp).toLocaleTimeString()}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* CUSTOMER PORTAL */}
        {/* ======================================================== */}
        {currentUser.role === 'customer' && (
          <div className="dashboard-grid">
            <div className="col-sidebar">
              <div className="card">
                <h3 className="section-title"><TrendingUp size={18} /> Rate Quote Engine</h3>
                <form onSubmit={calculateQuote}>
                  <div className="form-group">
                    <label className="form-label">Pickup Hub / Area</label>
                    <select className="form-select" required value={quoteInput.pickupAreaId} onChange={e => setQuoteInput({...quoteInput, pickupAreaId: e.target.value})}>
                      <option value="">Select Area</option>
                      {areas.map(a => <option key={a.id} value={a.id}>{a.name} ({a.zone?.name})</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Pickup Detailed Address</label>
                    <input type="text" className="form-control" required placeholder="Indiranagar 12th cross" value={quoteInput.pickupAddress} onChange={e => setQuoteInput({...quoteInput, pickupAddress: e.target.value})} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Drop Hub / Area</label>
                    <select className="form-select" required value={quoteInput.dropAreaId} onChange={e => setQuoteInput({...quoteInput, dropAreaId: e.target.value})}>
                      <option value="">Select Area</option>
                      {areas.map(a => <option key={a.id} value={a.id}>{a.name} ({a.zone?.name})</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Drop Detailed Address</label>
                    <input type="text" className="form-control" required placeholder="HSR layout 4th sector" value={quoteInput.dropAddress} onChange={e => setQuoteInput({...quoteInput, dropAddress: e.target.value})} />
                  </div>

                  <div className="form-grid">
                    <div className="form-group">
                      <label className="form-label">L x B x H (cm)</label>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <input type="number" className="form-control" required placeholder="L" value={quoteInput.length} onChange={e => setQuoteInput({...quoteInput, length: e.target.value})} />
                        <input type="number" className="form-control" required placeholder="B" value={quoteInput.width} onChange={e => setQuoteInput({...quoteInput, width: e.target.value})} />
                        <input type="number" className="form-control" required placeholder="H" value={quoteInput.height} onChange={e => setQuoteInput({...quoteInput, height: e.target.value})} />
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Weight (kg)</label>
                      <input type="number" step="0.1" className="form-control" required placeholder="1.5" value={quoteInput.actualWeight} onChange={e => setQuoteInput({...quoteInput, actualWeight: e.target.value})} />
                    </div>
                  </div>

                  <div className="form-grid">
                    <div className="form-group">
                      <label className="form-label">Payment Mode</label>
                      <select className="form-select" value={quoteInput.paymentType} onChange={e => setQuoteInput({...quoteInput, paymentType: e.target.value})}>
                        <option value="Prepaid">Prepaid</option>
                        <option value="COD">COD Surcharge</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Scheduled Date</label>
                      <input type="date" className="form-control" value={quoteInput.scheduledDate} onChange={e => setQuoteInput({...quoteInput, scheduledDate: e.target.value})} />
                    </div>
                  </div>

                  {quoteError && <div className="badge status-failed mb-2" style={{ width: '100%' }}>{quoteError}</div>}
                  {orderCreateSuccess && <div className="badge status-delivered mb-2" style={{ width: '100%' }}>{orderCreateSuccess}</div>}

                  <button type="submit" className="btn btn-secondary" style={{ width: '100%', marginBottom: '0.5rem' }}>Calculate Delivery Fee</button>
                  
                  {calculatedQuote && (
                    <div className="quote-box">
                      <div className="quote-row"><span>Chargeable Weight:</span> <strong>{calculatedQuote.chargeableWeight} kg</strong></div>
                      <div className="quote-row"><span>Volumetric Weight:</span> <span>{calculatedQuote.volumetricWeight} kg</span></div>
                      <div className="quote-row"><span>Zones Detected:</span> <span>{calculatedQuote.pickupZone} ➔ {calculatedQuote.dropZone}</span></div>
                      <div className="quote-row"><span>COD Surcharge:</span> <span>Rs. {calculatedQuote.codCharge}</span></div>
                      <div className="quote-row quote-total"><span>Total Price:</span> <strong>Rs. {calculatedQuote.totalCharge}</strong></div>
                      
                      <button type="button" className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }} onClick={createOrder}>Confirm Order & Pay</button>
                    </div>
                  )}
                </form>
              </div>
            </div>

            <div className="col-main">
              <div className="card">
                <div className="flex-between mb-2">
                  <h2 className="section-title"><Package size={20} /> My Orders Tracker</h2>
                  <button className="btn btn-secondary btn-icon" onClick={fetchOrders}><RefreshCw size={16} /></button>
                </div>
                
                <div className="orders-table-container">
                  <table className="orders-table">
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>Pickup & Drop</th>
                        <th>Price</th>
                        <th>Scheduled</th>
                        <th>Status</th>
                        <th>Agent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.length === 0 ? (
                        <tr><td colSpan="6" className="empty-state">You have not placed any orders yet.</td></tr>
                      ) : (
                        orders.map(o => (
                          <tr key={o.id} style={{ cursor: 'pointer', background: selectedOrder?.id === o.id ? 'rgba(255, 255, 255, 0.05)' : '' }} onClick={() => fetchOrderHistory(o.id)}>
                            <td><strong>#{o.id}</strong></td>
                            <td>
                              <div>{o.pickupArea?.name} ➔ {o.dropArea?.name}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{o.pickupAddress}</div>
                            </td>
                            <td>Rs. {o.totalCharge}</td>
                            <td>{o.scheduledDate}</td>
                            <td><span className={`badge status-${o.status.toLowerCase().replace(' ', '')}`}>{o.status}</span></td>
                            <td>{o.agent?.name || <span className="text-secondary">Awaiting Assign</span>}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* CUSTOMER SUB-VIEW: LIVE STATUS & RESCHEDULE */}
              {selectedOrder && (
                <div className="card mt-3">
                  <div className="flex-between">
                    <h3 className="section-title">Tracking Timeline: Order #{selectedOrder.id}</h3>
                    <button className="btn btn-secondary btn-icon" onClick={() => setSelectedOrder(null)}><X size={16} /></button>
                  </div>

                  <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <p><strong>Pickup Location:</strong> {selectedOrder.pickupAddress} ({selectedOrder.pickupArea?.name})</p>
                      <p><strong>Drop Location:</strong> {selectedOrder.dropAddress} ({selectedOrder.dropArea?.name})</p>
                      <p><strong>Delivery Driver:</strong> {selectedOrder.agent ? `${selectedOrder.agent.name} (${selectedOrder.agent.phone})` : 'Awaiting assignment'}</p>
                      <p><strong>Logistics Type:</strong> {selectedOrder.orderType} Rate Card</p>
                      
                      {/* Reschedule UI on Failure */}
                      {selectedOrder.status === 'Failed' && (
                        <div className="card mt-2" style={{ border: '1px solid var(--danger)' }}>
                          <h4 className="text-danger" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><AlertCircle size={18} /> Delivery Attempt Failed</h4>
                          <p className="mt-1" style={{ fontSize: '0.9rem' }}>Reason: <strong>{selectedOrder.failureReason}</strong></p>
                          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>You can reschedule this delivery for a new date. We will assign a driver for the next attempt.</p>
                          
                          <form onSubmit={rescheduleOrder} className="mt-2">
                            <div className="form-group">
                              <label className="form-label">New Reschedule Date</label>
                              <input type="date" className="form-control" required value={rescheduleDate} onChange={e => setRescheduleDate(e.target.value)} />
                            </div>
                            {rescheduleError && <div className="badge status-failed mb-2">{rescheduleError}</div>}
                            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Confirm Reschedule Date</button>
                          </form>
                        </div>
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <h5>Live History Timeline</h5>
                      <div className="timeline">
                        {selectedOrderHistory.map((h, i) => (
                          <div key={h.id} className={`timeline-item completed ${h.toStatus === 'Failed' ? 'failed-node' : ''}`}>
                            <div className="timeline-dot"></div>
                            <div className="timeline-content">
                              <div className="timeline-title">{h.toStatus}</div>
                              <div style={{ fontSize: '0.85rem' }}>{h.remarks}</div>
                              <div className="timeline-meta">
                                <span>{new Date(h.timestamp).toLocaleString()}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* DELIVERY AGENT PORTAL */}
        {/* ======================================================== */}
        {currentUser.role === 'agent' && (
          <div className="dashboard-grid">
            <div className="col-sidebar">
              <div className="card mb-3">
                <h3 className="section-title"><User size={18} /> Driver Profile</h3>
                {agentProfile && (
                  <div>
                    <p><strong>Shift Status:</strong>{' '}
                      <span className={`badge status-${agentProfile.status === 'available' ? 'delivered' : agentProfile.status === 'busy' ? 'assigned' : 'draft'}`}>
                        {agentProfile.status}
                      </span>
                    </p>
                    <p className="mt-1"><strong>Current Hub:</strong> {agentProfile.currentZone?.name || 'Loading...'}</p>
                    
                    {/* Simulated GPS location controller */}
                    <div className="agent-map-sim mt-2">
                      <h5>GPS Coordinates Simulator</h5>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Click an area node to update your live coordinates:</p>
                      <div className="location-pins">
                        {areas.map(a => (
                          <button key={a.id} 
                            className={`pin-btn ${agentProfile.currentLatitude === a.latitude ? 'selected-pin' : ''}`}
                            onClick={() => simulateAgentStatus(agentProfile.status, a.name)}>
                            📌 {a.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3">
                      <h5>Shift Operations</h5>
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                        <button className="btn btn-secondary" style={{ flex: 1 }} disabled={agentProfile.status === 'busy'} onClick={() => simulateAgentStatus('available', 'MG Road')}>Go Online</button>
                        <button className="btn btn-danger" style={{ flex: 1 }} disabled={agentProfile.status === 'busy'} onClick={() => simulateAgentStatus('offline', 'MG Road')}>Go Offline</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="col-main">
              <div className="card">
                <h2 className="section-title"><Truck size={20} /> My assigned Shipments</h2>
                <div className="orders-table-container">
                  <table className="orders-table">
                    <thead>
                      <tr>
                        <th>Shipment</th>
                        <th>Pickup address</th>
                        <th>Drop address</th>
                        <th>Charges</th>
                        <th>Current Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.length === 0 ? (
                        <tr><td colSpan="5" className="empty-state">No shipments currently assigned. Go online or contact operations admin.</td></tr>
                      ) : (
                        orders.map(o => (
                          <tr key={o.id} style={{ cursor: 'pointer', background: selectedOrder?.id === o.id ? 'rgba(255, 255, 255, 0.05)' : '' }} onClick={() => fetchOrderHistory(o.id)}>
                            <td><strong>#{o.id}</strong></td>
                            <td>{o.pickupAddress} <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{o.pickupArea?.name}</span></td>
                            <td>{o.dropAddress} <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{o.dropArea?.name}</span></td>
                            <td>Rs. {o.totalCharge} ({o.paymentType})</td>
                            <td><span className={`badge status-${o.status.toLowerCase().replace(' ', '')}`}>{o.status}</span></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* AGENT STATUS TRANSITION TOOL */}
              {selectedOrder && (
                <div className="card mt-3">
                  <div className="flex-between">
                    <h3 className="section-title">Shipment Fulfillment: #{selectedOrder.id}</h3>
                    <button className="btn btn-secondary btn-icon" onClick={() => setSelectedOrder(null)}><X size={16} /></button>
                  </div>

                  <p><strong>Sender:</strong> {selectedOrder.customer?.name} ({selectedOrder.customer?.phone})</p>
                  <p><strong>Package Dimensions:</strong> {selectedOrder.length}x{selectedOrder.width}x{selectedOrder.height} cm | Weight: {selectedOrder.chargeableWeight} kg</p>
                  <p><strong>Payment Method:</strong> {selectedOrder.paymentType} - <strong>Total: Rs. {selectedOrder.totalCharge}</strong></p>
                  
                  {agentStatusError && <div className="badge status-failed mb-2">{agentStatusError}</div>}

                  <div className="mt-2" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                    <h5>Update Order Lifecycle</h5>
                    
                    {/* Visual transition buttons based on current state */}
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                      {selectedOrder.status === 'Assigned' && (
                        <button className="btn btn-primary" onClick={() => updateOrderStatus('Picked Up')}>📦 Confirm Parcel Picked Up</button>
                      )}
                      
                      {selectedOrder.status === 'Picked Up' && (
                        <button className="btn btn-primary" onClick={() => updateOrderStatus('In Transit')}>🚚 Mark In Transit</button>
                      )}

                      {selectedOrder.status === 'In Transit' && (
                        <button className="btn btn-primary" onClick={() => updateOrderStatus('Out for Delivery')}>🛵 Mark Out for Delivery</button>
                      )}

                      {selectedOrder.status === 'Out for Delivery' && (
                        <>
                          <button className="btn btn-primary" style={{ background: 'var(--success)' }} onClick={() => updateOrderStatus('Delivered')}>✅ Confirm Parcel Delivered</button>
                          
                          <div style={{ flex: 1, minWidth: '240px', display: 'flex', gap: '0.25rem' }}>
                            <input type="text" className="form-control" placeholder="Failure Reason (e.g. Recipient busy)" value={agentFailureReason} onChange={e => setAgentFailureReason(e.target.value)} />
                            <button className="btn btn-danger" style={{ whiteSpace: 'nowrap' }} 
                              onClick={() => {
                                if (!agentFailureReason) {
                                  alert('Please specify a failure reason');
                                  return;
                                }
                                updateOrderStatus('Failed', agentFailureReason);
                              }}>
                              ❌ Mark Failed
                            </button>
                          </div>
                        </>
                      )}

                      {['Delivered', 'Failed'].includes(selectedOrder.status) && (
                        <span className="badge status-draft" style={{ padding: '1rem', width: '100%', textAlign: 'center' }}>
                          Delivery attempt finished. Current Status: {selectedOrder.status}
                        </span>
                      )}
                    </div>
                  </div>

                  <h5 className="mt-3">Immutable Order History</h5>
                  <div className="timeline">
                    {selectedOrderHistory.map(h => (
                      <div key={h.id} className={`timeline-item completed ${h.toStatus === 'Failed' ? 'failed-node' : ''}`}>
                        <div className="timeline-dot"></div>
                        <div className="timeline-content">
                          <div className="timeline-title">{h.toStatus}</div>
                          <div style={{ fontSize: '0.85rem' }}>{h.remarks}</div>
                          <div className="timeline-meta">
                            <span>Actor: {h.actor?.name}</span>
                            <span>{new Date(h.timestamp).toLocaleString()}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ======================================================== */}
      {/* SIMULATED NOTIFICATION CENTER INBOX (Visual drawer) */}
      {/* ======================================================== */}
      <div className="notification-drawer-toggle" onClick={() => setIsNotificationOpen(!isNotificationOpen)}>
        <Bell size={24} color="white" />
        {notifications.length > 0 && (
          <span className="notification-badge">{notifications.length}</span>
        )}
      </div>

      <div className={`notification-panel ${isNotificationOpen ? 'open' : ''}`}>
        <div className="notification-panel-header">
          <h3>📬 Simulated Inbox</h3>
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            {currentUser?.role === 'admin' && (
              <button className="btn btn-secondary btn-icon" onClick={handleClearNotifications} title="Clear Logs"><Trash2 size={14} /></button>
            )}
            <button className="btn btn-secondary btn-icon" onClick={() => setIsNotificationOpen(false)}><X size={14} /></button>
          </div>
        </div>

        <div className="notification-list">
          {notifications.length === 0 ? (
            <p className="empty-state">No notifications dispatched yet. Try placing or updating an order.</p>
          ) : (
            notifications.map(n => (
              <div key={n.id} className="notification-card">
                <div className="notification-card-header">
                  <span className={`channel-tag channel-${n.channel}`}>{n.channel}</span>
                  <span>{new Date(n.timestamp).toLocaleTimeString()}</span>
                </div>
                {n.subject && <div className="notification-subject">{n.subject}</div>}
                <div className="notification-body">{n.body}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                  To: {n.recipientEmail || n.recipientPhone} | Order ID: #{n.orderId}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
