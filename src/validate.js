const STATUSES = ['on', 'outage', 'low_voltage'];
const BACKUPS = ['inverter', 'solar', 'power_bank', 'generator', 'none'];
const CATEGORIES = ['surge_protection', 'appliance_load', 'battery_care', 'fuel_saving', 'safety'];
const SEVERITIES = ['info', 'warning', 'critical'];

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

module.exports = { STATUSES, BACKUPS, CATEGORIES, SEVERITIES, clean, isEmail };
