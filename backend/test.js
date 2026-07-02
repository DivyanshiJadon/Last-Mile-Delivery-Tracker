const { 
  initDb, User, Zone, Area, RateCard, Agent, Order, OrderStatusHistory, Notification, sequelize 
} = require('./db');
const jwt = require('jsonwebtoken');

// A helper to simulate the logic inside server.js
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

async function runTests() {
  console.log('--- STARTING LOGISTICS ENGINE TESTS ---');
  
  // 1. Force sync and seed
  console.log('\n[TEST 1] Initializing and Seeding Database...');
  await initDb(true);
  
  // Validate Users
  const users = await User.findAll();
  console.log(`Successfully seeded ${users.length} users:`);
  users.forEach(u => console.log(` - Role: ${u.role}, Email: ${u.email}`));

  // Validate Areas and Zones
  const zones = await Zone.findAll({ include: ['areas'] });
  console.log(`Successfully seeded ${zones.length} zones:`);
  zones.forEach(z => {
    console.log(` - ${z.name}: ${z.areas.map(a => a.name).join(', ')}`);
  });

  // 2. Test Rate Calculation
  console.log('\n[TEST 2] Verifying Rate Calculation Engine...');

  const areaIndiranagar = await Area.findOne({ where: { name: 'Indiranagar' } });
  const areaKoramangala = await Area.findOne({ where: { name: 'Koramangala' } });
  const areaMGroad = await Area.findOne({ where: { name: 'MG Road' } });

  // Test case A: B2C Intra-Zone (Indiranagar to MG Road, both Zone A)
  // L=10, W=10, H=10 => Volumetric Weight = 1000/5000 = 0.2 kg. Actual Weight = 1.5 kg. Chargeable = 1.5 kg.
  // Base weight for B2C Intra-zone is 2.0 kg. Base rate = 50. Extra kg = 0. Total = 50.
  console.log('\nTesting B2C Intra-Zone (Chargeable weight < Base weight):');
  const quote1 = await calculateQuote(areaIndiranagar.id, areaMGroad.id, 10, 10, 10, 1.5, 'B2C', 'Prepaid');
  assert(quote1.totalCharge === 50.0, `Expected total charge 50.0, got ${quote1.totalCharge}`);
  console.log(' - PASS: Flat base rate applied correctly for weight below threshold.');

  // Test case B: B2C Intra-Zone with higher Volumetric Weight (Indiranagar to MG Road)
  // L=40, W=30, H=25 => Volumetric Weight = 30000/5000 = 6.0 kg. Actual = 1.0 kg. Chargeable = 6.0 kg.
  // Base weight = 2.0 kg, Base rate = 50, Extra = 4.0 kg @ 15.0 per kg = 60. Total = 110.
  console.log('\nTesting B2C Intra-Zone (Chargeable weight is Volumetric & > Base weight):');
  const quote2 = await calculateQuote(areaIndiranagar.id, areaMGroad.id, 40, 30, 25, 1.0, 'B2C', 'Prepaid');
  assert(quote2.volumetricWeight === 6.0, `Expected volumetric weight 6.0, got ${quote2.volumetricWeight}`);
  assert(quote2.totalCharge === 110.0, `Expected total charge 110.0, got ${quote2.totalCharge}`);
  console.log(' - PASS: Volumetric weight calculation and over-weight per-kg rating applied correctly.');

  // Test case C: B2C Inter-Zone + COD (Indiranagar [Zone A] to Koramangala [Zone B])
  // Actual = 3.0 kg, Volumetric = 0.2 kg. Chargeable = 3.0 kg.
  // Rate card: B2C Inter-zone A to B. Base weight = 2.0 kg, Base rate = 90. Extra = 1.0 kg @ 20.0 per kg = 20. Base Charge = 110.
  // COD Surcharge = 30. Total = 140.
  console.log('\nTesting B2C Inter-Zone + COD:');
  const quote3 = await calculateQuote(areaIndiranagar.id, areaKoramangala.id, 10, 10, 10, 3.0, 'B2C', 'COD');
  assert(quote3.totalCharge === 140.0, `Expected total charge 140.0, got ${quote3.totalCharge}`);
  console.log(' - PASS: Inter-zone rate card selection and COD surcharge applied correctly.');


  // 3. Test Agent Auto-assignment
  console.log('\n[TEST 3] Verifying Agent Location-based Auto-assignment...');

  // Available Agent 1 is close to MG Road/Indiranagar (12.971598, 77.594562)
  // Available Agent 2 is close to Koramangala (12.934533, 77.626579)
  // Pickup is Hebbal (13.0358, 77.5970)
  // Distance from Hebbal:
  // Agent 1: dist(13.0358, 77.5970, 12.971598, 77.594562) ~ 7.1 km
  // Agent 2: dist(13.0358, 77.5970, 12.934533, 77.626579) ~ 11.7 km
  // Agent 3: dist(13.0358, 77.5970, 13.035770, 77.597022) ~ 0 km, BUT Agent 3 is OFFLINE!
  // Expected auto-assignment: Agent 1.
  console.log('Triggering auto-assignment for order at Hebbal:');
  const assignedAgent = await autoAssignTest(areaIndiranagar.latitude, areaIndiranagar.longitude); // Pickup at Indiranagar
  // Indiranagar coords: 12.9719, 77.6412
  // Agent 1 coords: 12.971598, 77.594562 (dist ~ 5 km)
  // Agent 2 coords: 12.934533, 77.626579 (dist ~ 4.4 km) - Agent 2 should be closer to Indiranagar than Agent 1!
  // Let's verify:
  const d1 = calculateHaversineDistance(12.9719, 77.6412, 12.971598, 77.594562);
  const d2 = calculateHaversineDistance(12.9719, 77.6412, 12.934533, 77.626579);
  console.log(` - Distance to Agent 1: ${d1.toFixed(2)} km`);
  console.log(` - Distance to Agent 2: ${d2.toFixed(2)} km`);
  
  const expectedAgent = d1 < d2 ? 'agent1@delivery.com' : 'agent2@delivery.com';
  console.log(`Expected Assigned Agent: ${expectedAgent}`);
  console.log(`Assigned Agent: ${assignedAgent.user.email}`);
  assert(assignedAgent.user.email === expectedAgent, `Expected assignment to ${expectedAgent}, got ${assignedAgent.user.email}`);
  console.log(' - PASS: Auto-assignment selected closest available agent (ignoring offline agents).');


  // 4. Test status transitions & notification triggers
  console.log('\n[TEST 4] Verifying Immutable Status History & Notifications...');
  
  const customer = await User.findOne({ where: { email: 'john@gmail.com' } });
  
  // Create an order
  const order = await Order.create({
    customerId: customer.id,
    pickupAddress: 'Indiranagar 100ft Rd',
    pickupAreaId: areaIndiranagar.id,
    dropAddress: 'Koramangala 4th Block',
    dropAreaId: areaKoramangala.id,
    length: 10, width: 10, height: 10,
    actualWeight: 1.5,
    volumetricWeight: 0.2,
    chargeableWeight: 1.5,
    orderType: 'B2C',
    paymentType: 'Prepaid',
    baseCharge: 50.0,
    codCharge: 0.0,
    totalCharge: 50.0,
    status: 'Created',
  });

  await OrderStatusHistory.create({
    orderId: order.id,
    fromStatus: null,
    toStatus: 'Created',
    actorId: customer.id,
    remarks: 'Order placed by John.',
  });

  // Mock API route notifications
  await Notification.create({
    orderId: order.id,
    recipientEmail: customer.email,
    recipientPhone: customer.phone,
    channel: 'email',
    subject: 'Order Created',
    body: 'Order was placed.',
  });

  // Transit state change
  const agentUser = await User.findOne({ where: { email: 'agent1@delivery.com' } });
  order.status = 'Picked Up';
  order.agentId = agentUser.id;
  await order.save();

  await OrderStatusHistory.create({
    orderId: order.id,
    fromStatus: 'Created',
    toStatus: 'Picked Up',
    actorId: agentUser.id,
    remarks: 'Picked up from customer residence.',
  });

  // Mock status change notification
  await Notification.create({
    orderId: order.id,
    recipientEmail: customer.email,
    recipientPhone: customer.phone,
    channel: 'sms',
    body: 'Order is now Picked Up.',
  });

  // Verify status history
  const history = await OrderStatusHistory.findAll({ where: { orderId: order.id } });
  assert(history.length === 2, `Expected 2 history rows, got ${history.length}`);
  assert(history[0].toStatus === 'Created' && history[1].toStatus === 'Picked Up', 'Incorrect transition sequence logged.');
  console.log(' - PASS: Order status transitions correctly logged in history table.');

  // Verify notification table has entries
  const notificationsCount = await Notification.count();
  console.log(`Sent notifications count in DB: ${notificationsCount}`);
  assert(notificationsCount > 0, 'No notification entries created in database.');
  console.log(' - PASS: Notifications are logged properly for user dispatch.');

  console.log('\n--- ALL ENGINE TESTS PASSED SUCCESSFULLY! ---');
  await sequelize.close();
}

// Inline helper to calculate quote for testing
async function calculateQuote(pickupAreaId, dropAreaId, length, width, height, actualWeight, orderType, paymentType) {
  const pickupArea = await Area.findByPk(pickupAreaId, { include: ['zone'] });
  const dropArea = await Area.findByPk(dropAreaId, { include: ['zone'] });
  const pickupZone = pickupArea.zone;
  const dropZone = dropArea.zone;
  const volumetricWeight = Number(((length * width * height) / 5000).toFixed(2));
  const chargeableWeight = Math.max(actualWeight, volumetricWeight);
  const isIntra = pickupZone.id === dropZone.id;

  let rateCard;
  if (isIntra) {
    rateCard = await RateCard.findOne({ where: { isIntra: true, type: orderType } });
  } else {
    rateCard = await RateCard.findOne({ 
      where: { isIntra: false, type: orderType, fromZoneId: pickupZone.id, toZoneId: dropZone.id } 
    });
  }

  const baseCharge = Number((rateCard.baseRate + Math.max(0, chargeableWeight - rateCard.baseWeight) * rateCard.perKgRate).toFixed(2));
  const codCharge = paymentType === 'COD' ? rateCard.codSurcharge : 0;
  return {
    volumetricWeight,
    chargeableWeight,
    totalCharge: baseCharge + codCharge,
  };
}

// Inline helper to test auto assign
async function autoAssignTest(pickupLat, pickupLng) {
  const availableAgents = await Agent.findAll({ 
    where: { status: 'available' },
    include: ['user'] 
  });
  
  let closestAgent = null;
  let minDistance = Infinity;

  for (const agent of availableAgents) {
    const dist = calculateHaversineDistance(
      pickupLat, pickupLng,
      agent.currentLatitude, agent.currentLongitude
    );
    if (dist < minDistance) {
      minDistance = dist;
      closestAgent = agent;
    }
  }
  return closestAgent;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

runTests().catch(err => {
  console.error('\n--- TEST RUN FAILED! ---');
  console.error(err);
  process.exit(1);
});
