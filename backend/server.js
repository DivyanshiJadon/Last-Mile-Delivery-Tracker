const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const { 
  sequelize, User, Zone, Area, RateCard, Agent, Order, OrderStatusHistory, Notification, initDb 
} = require('./db');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_last_mile_delivery_key';

// ----------------------------------------------------
// Authentication Middleware
// ----------------------------------------------------
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return res.status(401).json({ error: 'Access token missing' });

  const token = authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token format invalid' });

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ error: 'Token invalid or expired' });
    req.user = decoded;
    next();
  });
};

const authorize = (roles = []) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges' });
    }
    next();
  };
};

// Helper to create notifications
async function createNotification(orderId, email, phone, channel, subject, body) {
  try {
    await Notification.create({
      orderId,
      recipientEmail: email,
      recipientPhone: phone,
      channel,
      subject,
      body,
    });
  } catch (err) {
    console.error('Failed to create notification record:', err);
  }
}

// Helper for Haversine distance (in km)
function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// ----------------------------------------------------
// Auth Routes
// ----------------------------------------------------
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role, phone, companyName } = req.body;
  try {
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Missing required registration details' });
    }

    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) return res.status(400).json({ error: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      phone,
      companyName: role === 'customer' ? companyName : null,
    });

    // If role is agent, initialize Agent location profile
    if (role === 'agent') {
      const zoneA = await Zone.findOne({ order: [['id', 'ASC']] });
      await Agent.create({
        userId: user.id,
        status: 'available',
        currentLatitude: 12.9716, // Bangalore center default
        currentLongitude: 77.5946,
        currentZoneId: zoneA ? zoneA.id : null,
      });
    }

    const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone, companyName: user.companyName } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = await User.findOne({ where: { email } });
    if (!user) return res.status(400).json({ error: 'Invalid email or password' });

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return res.status(400).json({ error: 'Invalid email or password' });

    const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone, companyName: user.companyName } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: ['id', 'name', 'email', 'role', 'phone', 'companyName'],
    });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// Zones, Areas & Rates Configuration Routes
// ----------------------------------------------------
app.get('/api/zones', async (req, res) => {
  try {
    const zones = await Zone.findAll({ include: [{ model: Area, as: 'areas' }] });
    res.json(zones);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/zones', authenticate, authorize(['admin']), async (req, res) => {
  const { name, description } = req.body;
  try {
    const zone = await Zone.create({ name, description });
    res.status(201).json(zone);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/areas', async (req, res) => {
  try {
    const areas = await Area.findAll({ include: [{ model: Zone, as: 'zone', attributes: ['name'] }] });
    res.json(areas);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/areas', authenticate, authorize(['admin']), async (req, res) => {
  const { name, latitude, longitude, zoneId } = req.body;
  try {
    const area = await Area.create({ name, latitude, longitude, zoneId });
    res.status(201).json(area);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/rate-cards', authenticate, async (req, res) => {
  try {
    const rates = await RateCard.findAll({
      include: [
        { model: Zone, as: 'fromZone', attributes: ['name'] },
        { model: Zone, as: 'toZone', attributes: ['name'] },
      ],
    });
    res.json(rates);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rate-cards', authenticate, authorize(['admin']), async (req, res) => {
  const { name, type, isIntra, fromZoneId, toZoneId, baseWeight, baseRate, perKgRate, codSurcharge } = req.body;
  try {
    const rate = await RateCard.create({
      name,
      type,
      isIntra,
      fromZoneId: isIntra ? null : fromZoneId,
      toZoneId: isIntra ? null : toZoneId,
      baseWeight,
      baseRate,
      perKgRate,
      codSurcharge,
    });
    res.status(201).json(rate);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Delete rate card
app.delete('/api/rate-cards/:id', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const rate = await RateCard.findByPk(req.params.id);
    if (!rate) return res.status(404).json({ error: 'Rate card not found' });
    await rate.destroy();
    res.json({ message: 'Rate card deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// Core Calculation helper
// ----------------------------------------------------
async function calculateQuoteInternal({ 
  pickupAreaId, pickupAreaName, 
  dropAreaId, dropAreaName, 
  length, width, height, actualWeight, orderType, paymentType 
}) {
  let pickupArea = null;
  let dropArea = null;

  // Resolve Pickup Area
  const parsedPickupAreaId = parseInt(pickupAreaId);
  if (pickupAreaName && pickupAreaName.trim() !== '') {
    pickupArea = await Area.findOne({ 
      where: { name: pickupAreaName.trim() }, 
      include: ['zone'] 
    });
    if (!pickupArea) {
      let defaultZone = await Zone.findOne({ order: [['id', 'ASC']] });
      if (!defaultZone) {
        defaultZone = await Zone.create({ name: 'Default Zone', description: 'Auto-created zone for custom areas' });
      }
      pickupArea = await Area.create({
        name: pickupAreaName.trim(),
        latitude: 12.9716,
        longitude: 77.5946,
        zoneId: defaultZone.id
      });
      pickupArea = await Area.findByPk(pickupArea.id, { include: ['zone'] });
    }
  } else if (!isNaN(parsedPickupAreaId)) {
    pickupArea = await Area.findByPk(parsedPickupAreaId, { include: ['zone'] });
  }

  // Resolve Drop Area
  const parsedDropAreaId = parseInt(dropAreaId);
  if (dropAreaName && dropAreaName.trim() !== '') {
    dropArea = await Area.findOne({ 
      where: { name: dropAreaName.trim() }, 
      include: ['zone'] 
    });
    if (!dropArea) {
      let defaultZone = await Zone.findOne({ order: [['id', 'ASC']] });
      if (!defaultZone) {
        defaultZone = await Zone.create({ name: 'Default Zone', description: 'Auto-created zone for custom areas' });
      }
      dropArea = await Area.create({
        name: dropAreaName.trim(),
        latitude: 12.9716,
        longitude: 77.5946,
        zoneId: defaultZone.id
      });
      dropArea = await Area.findByPk(dropArea.id, { include: ['zone'] });
    }
  } else if (!isNaN(parsedDropAreaId)) {
    dropArea = await Area.findByPk(parsedDropAreaId, { include: ['zone'] });
  }

  if (!pickupArea || !dropArea) {
    throw new Error('Invalid pickup or drop area selection');
  }

  const pickupZone = pickupArea.zone;
  const dropZone = dropArea.zone;

  if (!pickupZone || !dropZone) {
    throw new Error('Areas must be mapped to valid delivery zones');
  }

  // Calculate Volumetric Weight: L * B * H / 5000
  const volumetricWeight = Number(((length * width * height) / 5000).toFixed(2));
  const chargeableWeight = Math.max(actualWeight, volumetricWeight);

  // Determine if Intra-zone or Inter-zone
  const isIntra = pickupZone.id === dropZone.id;

  let rateCard = null;

  if (isIntra) {
    // Find rate card for intra-zone B2B/B2C
    rateCard = await RateCard.findOne({
      where: { isIntra: true, type: orderType },
    });
  } else {
    // Find rate card for inter-zone matching fromZone and toZone
    rateCard = await RateCard.findOne({
      where: {
        isIntra: false,
        type: orderType,
        fromZoneId: pickupZone.id,
        toZoneId: dropZone.id,
      },
    });

    // If specific zone combination rate card is not found, fallback to any inter-zone rate card for that type
    if (!rateCard) {
      rateCard = await RateCard.findOne({
        where: { isIntra: false, type: orderType },
      });
    }
  }

  if (!rateCard) {
    throw new Error(`No rate card configured for ${orderType} (${isIntra ? 'Intra-Zone' : 'Inter-Zone: ' + pickupZone.name + ' to ' + dropZone.name})`);
  }

  // Formula: Base Rate + max(0, chargeableWeight - baseWeight) * perKgRate
  const baseCharge = Number(
    (rateCard.baseRate + Math.max(0, chargeableWeight - rateCard.baseWeight) * rateCard.perKgRate).toFixed(2)
  );

  // COD Charge
  const codCharge = paymentType === 'COD' ? rateCard.codSurcharge : 0;
  const totalCharge = Number((baseCharge + codCharge).toFixed(2));

  return {
    volumetricWeight,
    chargeableWeight,
    baseCharge,
    codCharge,
    totalCharge,
    pickupZone: pickupZone.name,
    dropZone: dropZone.name,
    rateCardName: rateCard.name,
    pickupAreaId: pickupArea.id,
    dropAreaId: dropArea.id,
  };
}

// ----------------------------------------------------
// Order Routes
// ----------------------------------------------------

// 1. Calculate a quote (No authentication required to view before log in/place order)
app.post('/api/orders/quote', async (req, res) => {
  const { pickupAreaId, dropAreaId, length, width, height, actualWeight, orderType, paymentType } = req.body;
  try {
    const quote = await calculateQuoteInternal({
      pickupAreaId: parseInt(pickupAreaId),
      dropAreaId: parseInt(dropAreaId),
      length: parseFloat(length),
      width: parseFloat(width),
      height: parseFloat(height),
      actualWeight: parseFloat(actualWeight),
      orderType,
      paymentType,
    });
    res.json(quote);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 2. Place Order (Authenticated)
app.post('/api/orders', authenticate, async (req, res) => {
  const { 
    pickupAddress, pickupAreaId, dropAddress, dropAreaId, 
    length, width, height, actualWeight, orderType, paymentType, 
    scheduledDate, customerId 
  } = req.body;

  try {
    // Determine customer ID (Admins can place on behalf of customers)
    let finalCustomerId = req.user.id;
    let customerUser = null;

    if (req.user.role === 'admin') {
      if (!customerId) {
        return res.status(400).json({ error: 'Admin must specify customerId' });
      }
      finalCustomerId = customerId;
    }
    
    customerUser = await User.findByPk(finalCustomerId);
    if (!customerUser) return res.status(400).json({ error: 'Customer not found' });

    // Calculate rates internally to prevent client tampering
    const rates = await calculateQuoteInternal({
      pickupAreaId: parseInt(pickupAreaId),
      dropAreaId: parseInt(dropAreaId),
      length: parseFloat(length),
      width: parseFloat(width),
      height: parseFloat(height),
      actualWeight: parseFloat(actualWeight),
      orderType,
      paymentType,
    });

    const order = await Order.create({
      customerId: finalCustomerId,
      pickupAddress,
      pickupAreaId: parseInt(pickupAreaId),
      dropAddress,
      dropAreaId: parseInt(dropAreaId),
      length: parseFloat(length),
      width: parseFloat(width),
      height: parseFloat(height),
      actualWeight: parseFloat(actualWeight),
      volumetricWeight: rates.volumetricWeight,
      chargeableWeight: rates.chargeableWeight,
      orderType,
      paymentType,
      baseCharge: rates.baseCharge,
      codCharge: rates.codCharge,
      totalCharge: rates.totalCharge,
      scheduledDate: scheduledDate || new Date().toISOString().split('T')[0],
      status: 'Created',
      rescheduleCount: 0,
    });

    // Write to status history
    await OrderStatusHistory.create({
      orderId: order.id,
      fromStatus: null,
      toStatus: 'Created',
      actorId: req.user.id,
      remarks: 'Order created successfully.',
    });

    // Send notifications
    const subject = `Order Placed Successfully - Tracking ID: #${order.id}`;
    const body = `Dear ${customerUser.name},\n\nYour last-mile delivery order #${order.id} has been placed. \nPickup: ${pickupAddress}\nDrop: ${dropAddress}\nTotal Charges: Rs. ${order.totalCharge} (${paymentType}).\nScheduled Date: ${order.scheduledDate}.\n\nThank you for choosing Antigravity Logistics!`;
    
    await createNotification(order.id, customerUser.email, customerUser.phone, 'email', subject, body);
    await createNotification(order.id, customerUser.email, customerUser.phone, 'sms', null, `Order #${order.id} placed successfully. Total: Rs. ${order.totalCharge}. Track at http://delivery-tracker.com/track/${order.id}`);

    res.status(201).json(order);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 3. Get all orders (Filters based on role & query parameters)
app.get('/api/orders', authenticate, async (req, res) => {
  const { status, zoneId, agentId } = req.query;
  const where = {};
  
  // Role based visibility
  if (req.user.role === 'customer') {
    where.customerId = req.user.id;
  } else if (req.user.role === 'agent') {
    where.agentId = req.user.id;
  }

  // Query parameter filters
  if (status) where.status = status;
  if (agentId) where.agentId = agentId;

  try {
    let orderInclude = [
      { model: User, as: 'customer', attributes: ['name', 'email', 'phone', 'companyName'] },
      { model: User, as: 'agent', attributes: ['name', 'phone'] },
      { 
        model: Area, 
        as: 'pickupArea', 
        include: [{ model: Zone, as: 'zone', attributes: ['id', 'name'] }] 
      },
      { 
        model: Area, 
        as: 'dropArea', 
        include: [{ model: Zone, as: 'zone', attributes: ['id', 'name'] }] 
      },
    ];

    let orders = await Order.findAll({
      where,
      include: orderInclude,
      order: [['id', 'DESC']],
    });

    // Post-filter by zone ID (since it requires checking pickupArea.zone.id)
    if (zoneId) {
      orders = orders.filter(o => 
        (o.pickupArea?.zone?.id === parseInt(zoneId)) || 
        (o.dropArea?.zone?.id === parseInt(zoneId))
      );
    }

    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Get detailed order (with full timeline and history)
app.get('/api/orders/:id', authenticate, async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id, {
      include: [
        { model: User, as: 'customer', attributes: ['name', 'email', 'phone', 'companyName'] },
        { model: User, as: 'agent', attributes: ['name', 'phone'] },
        { model: Area, as: 'pickupArea', include: ['zone'] },
        { model: Area, as: 'dropArea', include: ['zone'] },
      ],
    });

    if (!order) return res.status(404).json({ error: 'Order not found' });

    // Validate customer access
    if (req.user.role === 'customer' && order.customerId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this order' });
    }
    // Validate agent access
    if (req.user.role === 'agent' && order.agentId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: You are not the assigned agent' });
    }

    const history = await OrderStatusHistory.findAll({
      where: { orderId: order.id },
      include: [{ model: User, as: 'actor', attributes: ['name', 'role'] }],
      order: [['timestamp', 'ASC']],
    });

    res.json({ order, history });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Assign Agent (Manual or Auto)
app.put('/api/orders/:id/assign', authenticate, authorize(['admin']), async (req, res) => {
  const { mode, agentId } = req.body; // mode: 'manual' or 'auto'
  try {
    const order = await Order.findByPk(req.params.id, { include: ['pickupArea'] });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status !== 'Created') {
      return res.status(400).json({ error: `Cannot assign agents to order in status: ${order.status}` });
    }

    let finalAgentId = null;
    let agentProfile = null;

    if (mode === 'manual') {
      if (!agentId) return res.status(400).json({ error: 'Agent ID is required for manual assignment' });
      agentProfile = await Agent.findOne({ where: { userId: agentId }, include: ['user'] });
      if (!agentProfile) return res.status(404).json({ error: 'Agent profile not found' });
      if (agentProfile.status !== 'available') {
        return res.status(400).json({ error: 'Selected agent is currently busy or offline' });
      }
      finalAgentId = agentId;
    } else if (mode === 'auto') {
      // Auto-assign: nearest available agent based on pickup coordinates
      const pickupArea = order.pickupArea;
      const availableAgents = await Agent.findAll({ 
        where: { status: 'available' },
        include: ['user'] 
      });

      if (availableAgents.length === 0) {
        return res.status(400).json({ error: 'No available delivery agents at this time.' });
      }

      let closestAgent = null;
      let minDistance = Infinity;

      for (const agent of availableAgents) {
        const dist = calculateHaversineDistance(
          pickupArea.latitude, pickupArea.longitude,
          agent.currentLatitude, agent.currentLongitude
        );
        if (dist < minDistance) {
          minDistance = dist;
          closestAgent = agent;
        }
      }

      agentProfile = closestAgent;
      finalAgentId = closestAgent.userId;
    } else {
      return res.status(400).json({ error: 'Invalid assignment mode' });
    }

    // Perform atomic transaction manually
    const prevStatus = order.status;
    order.agentId = finalAgentId;
    order.status = 'Assigned';
    await order.save();

    // Mark agent busy
    agentProfile.status = 'busy';
    await agentProfile.save();

    // Log to history
    await OrderStatusHistory.create({
      orderId: order.id,
      fromStatus: prevStatus,
      toStatus: 'Assigned',
      actorId: req.user.id,
      remarks: mode === 'auto' ? 'Auto-assigned to nearest agent based on distance.' : 'Manually assigned by administrator.',
    });

    // Notify Agent and Customer
    const customerUser = await User.findByPk(order.customerId);
    const agentUser = agentProfile.user;

    // Agent SMS
    await createNotification(
      order.id, agentUser.email, agentUser.phone, 'sms', null,
      `New Delivery Assigned: Order #${order.id}. Pickup from ${order.pickupAddress}. Please head to location.`
    );
    // Customer Email
    await createNotification(
      order.id, customerUser.email, customerUser.phone, 'email',
      `Delivery Agent Assigned - Order #${order.id}`,
      `Dear ${customerUser.name},\n\nYour order #${order.id} has been assigned to delivery agent ${agentUser.name} (${agentUser.phone}). They will pick up the parcel shortly.\n\nTrack progress: http://delivery-tracker.com/track/${order.id}`
    );

    res.json({ message: 'Agent assigned successfully', agentName: agentUser.name, order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Update status (Agent or Admin)
app.put('/api/orders/:id/status', authenticate, async (req, res) => {
  const { status, failureReason } = req.body;
  try {
    const order = await Order.findByPk(req.params.id, { include: ['customer', 'agent'] });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    // Validate rights
    const isAdmin = req.user.role === 'admin';
    const isAssignedAgent = req.user.role === 'agent' && order.agentId === req.user.id;

    if (!isAdmin && !isAssignedAgent) {
      return res.status(403).json({ error: 'Unauthorized to update this order status' });
    }

    const prevStatus = order.status;

    // Valid Status Lifecycle validations for agents
    if (!isAdmin) {
      const validTransitions = {
        'Assigned': ['Picked Up'],
        'Picked Up': ['In Transit'],
        'In Transit': ['Out for Delivery'],
        'Out for Delivery': ['Delivered', 'Failed'],
      };

      if (!validTransitions[prevStatus] || !validTransitions[prevStatus].includes(status)) {
        return res.status(400).json({ 
          error: `Agent cannot transition order status from ${prevStatus} directly to ${status}.` 
        });
      }
    }

    // Apply status update
    order.status = status;
    let agentMessage = '';
    
    if (status === 'Failed') {
      if (!failureReason) {
        return res.status(400).json({ error: 'Failure reason is required when marking order as Failed' });
      }
      order.failureReason = failureReason;
      
      // Release agent back to available
      if (order.agentId) {
        const agentProfile = await Agent.findOne({ where: { userId: order.agentId } });
        if (agentProfile) {
          agentProfile.status = 'available';
          await agentProfile.save();
        }
      }
      agentMessage = `Delivery failed. Reason: ${failureReason}.`;
    } else if (status === 'Delivered') {
      order.failureReason = null;
      
      // Release agent back to available
      if (order.agentId) {
        const agentProfile = await Agent.findOne({ where: { userId: order.agentId } });
        if (agentProfile) {
          agentProfile.status = 'available';
          await agentProfile.save();
        }
      }
      agentMessage = 'Parcel successfully delivered.';
    }

    await order.save();

    // Log history
    await OrderStatusHistory.create({
      orderId: order.id,
      fromStatus: prevStatus,
      toStatus: status,
      actorId: req.user.id,
      remarks: failureReason || `Status updated from ${prevStatus} to ${status}.`,
    });

    // Customer Notification Templates
    let customerSubject = `Order Status Update: ${status} - ID: #${order.id}`;
    let customerBody = `Dear ${order.customer.name},\n\nYour order #${order.id} status is now: ${status}.\n${agentMessage}\n\nTrack progress: http://delivery-tracker.com/track/${order.id}`;

    if (status === 'Failed') {
      customerSubject = `Action Required: Delivery Failed for Order #${order.id}`;
      customerBody = `Dear ${order.customer.name},\n\nWe regret to inform you that the delivery attempt for order #${order.id} failed.\nReason: ${failureReason}\n\nPlease log in to your dashboard to reschedule a new delivery date.\n\nThank you,\nAntigravity Logistics`;
    }

    await createNotification(order.id, order.customer.email, order.customer.phone, 'email', customerSubject, customerBody);
    await createNotification(order.id, order.customer.email, order.customer.phone, 'sms', null, `Order #${order.id} is now ${status}. ${agentMessage}`);

    res.json({ message: 'Order status updated successfully', order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Reschedule a failed order (Customer)
app.put('/api/orders/:id/reschedule', authenticate, authorize(['customer']), async (req, res) => {
  const { scheduledDate } = req.body;
  try {
    if (!scheduledDate) return res.status(400).json({ error: 'Rescheduled date is required' });

    const order = await Order.findByPk(req.params.id, { include: ['customer'] });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    // Validate ownership
    if (order.customerId !== req.user.id) {
      return res.status(403).json({ error: 'Only the order owner can reschedule' });
    }

    // Must be in Failed status
    if (order.status !== 'Failed') {
      return res.status(400).json({ error: 'Only failed orders can be rescheduled' });
    }

    const prevStatus = order.status;

    // Reset status to 'Created', remove agent (must reassign), increment reschedule count
    order.status = 'Created';
    order.agentId = null;
    order.scheduledDate = scheduledDate;
    order.rescheduleCount += 1;
    order.failureReason = null;
    await order.save();

    // Log history
    await OrderStatusHistory.create({
      orderId: order.id,
      fromStatus: prevStatus,
      toStatus: 'Created',
      actorId: req.user.id,
      remarks: `Order rescheduled by customer for new date: ${scheduledDate} (Reschedule attempt #${order.rescheduleCount}).`,
    });

    // Notify customer
    await createNotification(
      order.id, order.customer.email, order.customer.phone, 'email',
      `Order Rescheduled - ID: #${order.id}`,
      `Dear ${order.customer.name},\n\nYour order #${order.id} has been rescheduled for ${scheduledDate}.\nWe will assign a new agent to fulfill this delivery shortly.\n\nThank you,\nAntigravity Logistics`
    );

    res.json({ message: 'Order rescheduled successfully', order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// Agent specific management routes (Status / Simulated Location)
// ----------------------------------------------------
app.get('/api/agents', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const agents = await Agent.findAll({
      include: [
        { model: User, as: 'user', attributes: ['name', 'email', 'phone'] },
        { model: Zone, as: 'currentZone', attributes: ['name'] },
      ]
    });
    res.json(agents);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Agent fetches their own coordinates & status
app.get('/api/agent-profile', authenticate, authorize(['agent']), async (req, res) => {
  try {
    const profile = await Agent.findOne({
      where: { userId: req.user.id },
      include: ['user', 'currentZone'],
    });
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Agent updates status or coordinates (Simulated GPS updates)
app.put('/api/agent-profile', authenticate, authorize(['agent']), async (req, res) => {
  const { status, latitude, longitude, zoneId } = req.body;
  try {
    const profile = await Agent.findOne({ where: { userId: req.user.id } });
    if (!profile) return res.status(404).json({ error: 'Agent profile not found' });

    if (status) profile.status = status;
    if (latitude) profile.currentLatitude = parseFloat(latitude);
    if (longitude) profile.currentLongitude = parseFloat(longitude);
    if (zoneId) profile.currentZoneId = parseInt(zoneId);

    await profile.save();
    res.json({ message: 'Agent profile updated successfully', profile });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// Mock Notifications Inbox Endpoint
// ----------------------------------------------------
app.get('/api/notifications', async (req, res) => {
  try {
    const notifications = await Notification.findAll({
      include: [{ model: Order, as: 'order', attributes: ['id', 'status'] }],
      order: [['timestamp', 'DESC']],
      limit: 50,
    });
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Clear all notifications (useful helper)
app.post('/api/notifications/clear', authenticate, authorize(['admin']), async (req, res) => {
  try {
    await Notification.destroy({ where: {}, truncate: true });
    res.json({ message: 'Notification log cleared' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// Start express backend
// ----------------------------------------------------
(async () => {
  try {
    await initDb();
    app.listen(PORT, () => {
      console.log(`Backend server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
  }
})();
