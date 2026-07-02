const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');
const bcrypt = require('bcryptjs');

// Initialize Sequelize with SQLite
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, 'database.sqlite'),
  logging: false, // Set to console.log to debug SQL queries
});

// Models Definition
const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('admin', 'customer', 'agent'), allowNull: false },
  phone: { type: DataTypes.STRING, allowNull: true },
  companyName: { type: DataTypes.STRING, allowNull: true }, // For B2B customers
});

const Zone = sequelize.define('Zone', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false, unique: true },
  description: { type: DataTypes.STRING, allowNull: true },
});

const Area = sequelize.define('Area', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false, unique: true },
  latitude: { type: DataTypes.DOUBLE, allowNull: false },
  longitude: { type: DataTypes.DOUBLE, allowNull: false },
});

const RateCard = sequelize.define('RateCard', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  type: { type: DataTypes.ENUM('B2B', 'B2C'), allowNull: false },
  isIntra: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  baseWeight: { type: DataTypes.DOUBLE, allowNull: false }, // in kg
  baseRate: { type: DataTypes.DOUBLE, allowNull: false },
  perKgRate: { type: DataTypes.DOUBLE, allowNull: false }, // rate per additional kg
  codSurcharge: { type: DataTypes.DOUBLE, allowNull: false, defaultValue: 0 },
});

const Agent = sequelize.define('Agent', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  status: { type: DataTypes.ENUM('available', 'busy', 'offline'), allowNull: false, defaultValue: 'available' },
  currentLatitude: { type: DataTypes.DOUBLE, allowNull: false },
  currentLongitude: { type: DataTypes.DOUBLE, allowNull: false },
});

const Order = sequelize.define('Order', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  status: { 
    type: DataTypes.ENUM('Draft', 'Created', 'Assigned', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Failed'), 
    allowNull: false, 
    defaultValue: 'Draft' 
  },
  pickupAddress: { type: DataTypes.STRING, allowNull: false },
  dropAddress: { type: DataTypes.STRING, allowNull: false },
  length: { type: DataTypes.DOUBLE, allowNull: false }, // in cm
  width: { type: DataTypes.DOUBLE, allowNull: false }, // in cm
  height: { type: DataTypes.DOUBLE, allowNull: false }, // in cm
  actualWeight: { type: DataTypes.DOUBLE, allowNull: false }, // in kg
  volumetricWeight: { type: DataTypes.DOUBLE, allowNull: false }, // L*B*H / 5000
  chargeableWeight: { type: DataTypes.DOUBLE, allowNull: false }, // max(actual, volumetric)
  orderType: { type: DataTypes.ENUM('B2B', 'B2C'), allowNull: false },
  paymentType: { type: DataTypes.ENUM('Prepaid', 'COD'), allowNull: false },
  baseCharge: { type: DataTypes.DOUBLE, allowNull: false },
  codCharge: { type: DataTypes.DOUBLE, allowNull: false, defaultValue: 0 },
  totalCharge: { type: DataTypes.DOUBLE, allowNull: false },
  scheduledDate: { type: DataTypes.DATEONLY, allowNull: true },
  failureReason: { type: DataTypes.STRING, allowNull: true },
  rescheduleCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
});

const OrderStatusHistory = sequelize.define('OrderStatusHistory', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fromStatus: { type: DataTypes.STRING, allowNull: true },
  toStatus: { type: DataTypes.STRING, allowNull: false },
  remarks: { type: DataTypes.STRING, allowNull: true },
  timestamp: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.NOW },
});

const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  recipientEmail: { type: DataTypes.STRING, allowNull: true },
  recipientPhone: { type: DataTypes.STRING, allowNull: true },
  channel: { type: DataTypes.ENUM('email', 'sms'), allowNull: false },
  subject: { type: DataTypes.STRING, allowNull: true },
  body: { type: DataTypes.TEXT, allowNull: false },
  timestamp: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.NOW },
});

// Relationships Definition
Area.belongsTo(Zone, { as: 'zone', foreignKey: 'zoneId' });
Zone.hasMany(Area, { as: 'areas', foreignKey: 'zoneId' });

RateCard.belongsTo(Zone, { as: 'fromZone', foreignKey: 'fromZoneId' });
RateCard.belongsTo(Zone, { as: 'toZone', foreignKey: 'toZoneId' });

Agent.belongsTo(User, { as: 'user', foreignKey: 'userId', onDelete: 'CASCADE' });
Agent.belongsTo(Zone, { as: 'currentZone', foreignKey: 'currentZoneId' });

Order.belongsTo(User, { as: 'customer', foreignKey: 'customerId' });
Order.belongsTo(User, { as: 'agent', foreignKey: 'agentId' }); // assigned agent user
Order.belongsTo(Area, { as: 'pickupArea', foreignKey: 'pickupAreaId' });
Order.belongsTo(Area, { as: 'dropArea', foreignKey: 'dropAreaId' });

OrderStatusHistory.belongsTo(Order, { as: 'order', foreignKey: 'orderId', onDelete: 'CASCADE' });
OrderStatusHistory.belongsTo(User, { as: 'actor', foreignKey: 'actorId' });

Notification.belongsTo(Order, { as: 'order', foreignKey: 'orderId', onDelete: 'SET NULL' });

// Database helper methods
async function initDb(force = false) {
  await sequelize.sync({ force });
  console.log('Database synced successfully.');

  // Seed default data if force is true or database is empty
  const userCount = await User.count();
  if (userCount === 0) {
    console.log('Seeding initial data...');
    
    // 1. Create Zones
    const zoneA = await Zone.create({ name: 'Zone A', description: 'Central & North District' });
    const zoneB = await Zone.create({ name: 'Zone B', description: 'South & East District' });

    // 2. Create Areas mapped to Zones
    const areas = [
      { name: 'MG Road', latitude: 12.9738, longitude: 77.6119, zoneId: zoneA.id },
      { name: 'Hebbal', latitude: 13.0358, longitude: 77.5970, zoneId: zoneA.id },
      { name: 'Indiranagar', latitude: 12.9719, longitude: 77.6412, zoneId: zoneA.id },
      { name: 'Koramangala', latitude: 12.9345, longitude: 77.6266, zoneId: zoneB.id },
      { name: 'HSR Layout', latitude: 12.9141, longitude: 77.6411, zoneId: zoneB.id },
      { name: 'Whitefield', latitude: 12.9698, longitude: 77.7499, zoneId: zoneB.id },
    ];
    for (const a of areas) {
      await Area.create(a);
    }

    // 3. Create Users (Admin, Customers, Agents)
    const adminPassword = await bcrypt.hash('admin123', 10);
    const customerPassword = await bcrypt.hash('customer123', 10);
    const agentPassword = await bcrypt.hash('agent123', 10);

    const adminUser = await User.create({
      name: 'Operations Admin',
      email: 'admin@delivery.com',
      passwordHash: adminPassword,
      role: 'admin',
      phone: '+919999999999',
    });

    const b2bCustomer = await User.create({
      name: 'Logistics Manager (B2B)',
      email: 'b2b@company.com',
      passwordHash: customerPassword,
      role: 'customer',
      phone: '+918888888888',
      companyName: 'Acme Logistics Corp',
    });

    const b2cCustomer = await User.create({
      name: 'John Doe (B2C)',
      email: 'john@gmail.com',
      passwordHash: customerPassword,
      role: 'customer',
      phone: '+917777777777',
    });

    const agent1User = await User.create({
      name: 'Ravi Kumar (Agent)',
      email: 'agent1@delivery.com',
      passwordHash: agentPassword,
      role: 'agent',
      phone: '+916666666661',
    });

    const agent2User = await User.create({
      name: 'Amit Singh (Agent)',
      email: 'agent2@delivery.com',
      passwordHash: agentPassword,
      role: 'agent',
      phone: '+916666666662',
    });

    const agent3User = await User.create({
      name: 'Vikram Sen (Agent - Offline)',
      email: 'agent3@delivery.com',
      passwordHash: agentPassword,
      role: 'agent',
      phone: '+916666666663',
    });

    // 4. Create Agent Profiles linked to Users
    await Agent.create({
      userId: agent1User.id,
      status: 'available',
      currentLatitude: 12.971598, // Close to MG Road/Indiranagar
      currentLongitude: 77.594562,
      currentZoneId: zoneA.id,
    });

    await Agent.create({
      userId: agent2User.id,
      status: 'available',
      currentLatitude: 12.934533, // Close to Koramangala/HSR
      currentLongitude: 77.626579,
      currentZoneId: zoneB.id,
    });

    await Agent.create({
      userId: agent3User.id,
      status: 'offline', // Offline agent
      currentLatitude: 13.035770, // Hebbal
      currentLongitude: 77.597022,
      currentZoneId: zoneA.id,
    });

    // 5. Create Rate Cards
    // Standard Rates: Base weight includes X kg, Base rate is flat charge, Per Kg rate for extra, COD surcharge flat
    // B2C Intra Zone
    await RateCard.create({
      name: 'B2C Intra-Zone Rate',
      type: 'B2C',
      isIntra: true,
      baseWeight: 2.0, // 2kg
      baseRate: 50.0,  // Rs. 50
      perKgRate: 15.0, // Rs. 15 per extra kg
      codSurcharge: 20.0, // Rs. 20 for COD
    });

    // B2B Intra Zone
    await RateCard.create({
      name: 'B2B Intra-Zone Rate',
      type: 'B2B',
      isIntra: true,
      baseWeight: 5.0, // 5kg
      baseRate: 100.0, // Rs. 100
      perKgRate: 10.0, // Rs. 10 per extra kg
      codSurcharge: 10.0, // Rs. 10 for COD
    });

    // B2C Inter Zone A -> B
    await RateCard.create({
      name: 'B2C Inter-Zone (A to B)',
      type: 'B2C',
      isIntra: false,
      fromZoneId: zoneA.id,
      toZoneId: zoneB.id,
      baseWeight: 2.0,
      baseRate: 90.0,
      perKgRate: 20.0,
      codSurcharge: 30.0,
    });

    // B2C Inter Zone B -> A
    await RateCard.create({
      name: 'B2C Inter-Zone (B to A)',
      type: 'B2C',
      isIntra: false,
      fromZoneId: zoneB.id,
      toZoneId: zoneA.id,
      baseWeight: 2.0,
      baseRate: 90.0,
      perKgRate: 20.0,
      codSurcharge: 30.0,
    });

    // B2B Inter Zone A -> B
    await RateCard.create({
      name: 'B2B Inter-Zone (A to B)',
      type: 'B2B',
      isIntra: false,
      fromZoneId: zoneA.id,
      toZoneId: zoneB.id,
      baseWeight: 5.0,
      baseRate: 200.0,
      perKgRate: 15.0,
      codSurcharge: 15.0,
    });

    // B2B Inter Zone B -> A
    await RateCard.create({
      name: 'B2B Inter-Zone (B to A)',
      type: 'B2B',
      isIntra: false,
      fromZoneId: zoneB.id,
      toZoneId: zoneA.id,
      baseWeight: 5.0,
      baseRate: 200.0,
      perKgRate: 15.0,
      codSurcharge: 15.0,
    });

    console.log('Seeding completed successfully!');
  }
}

module.exports = {
  sequelize,
  User,
  Zone,
  Area,
  RateCard,
  Agent,
  Order,
  OrderStatusHistory,
  Notification,
  initDb,
};
