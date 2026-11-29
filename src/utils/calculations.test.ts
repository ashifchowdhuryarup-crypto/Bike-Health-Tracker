import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFuelMileages,
  calculateServiceUrgency,
  checkMileageDropAlert,
  calculateMonthlyReports,
  calculateLifetimeStats,
  autoSyncServicesForOdometerChange,
  isFuelEntryAfterReset,
} from './calculations';
import { FuelEntry, ServiceItem, Bike, ServiceLog, RideRecord } from '../types';

test('calculateFuelMileages computes mileage per full fill correctly', () => {
  const entries: FuelEntry[] = [
    {
      id: '1',
      bikeId: 'b1',
      date: '2026-10-01',
      odometer: 10000,
      litres: 10,
      totalPrice: 1250,
      isFullTank: true,
    },
    {
      id: '2',
      bikeId: 'b1',
      date: '2026-10-10',
      odometer: 10400,
      litres: 10, // 400 km on 10 litres = 40 km/l
      totalPrice: 1250,
      isFullTank: true,
    },
    {
      id: '3',
      bikeId: 'b1',
      date: '2026-10-20',
      odometer: 10850,
      litres: 10, // 450 km on 10 litres = 45 km/l
      totalPrice: 1250,
      isFullTank: true,
    },
  ];

  const mileages = calculateFuelMileages(entries);
  assert.equal(mileages.get('1'), null, 'First full-tank entry has no baseline to calculate mileage from');
  assert.equal(mileages.get('2'), 40.0, 'Second full tank is 400 km / 10L = 40 km/l');
  assert.equal(mileages.get('3'), 45.0, 'Third full tank is 450 km / 10L = 45 km/l');
});

test('calculateFuelMileages accounts for intermediate partial fill litres', () => {
  const entries: FuelEntry[] = [
    {
      id: '1',
      bikeId: 'b1',
      date: '2026-10-01',
      odometer: 10000,
      litres: 10,
      totalPrice: 1250,
      isFullTank: true,
    },
    {
      id: '2',
      bikeId: 'b1',
      date: '2026-10-05',
      odometer: 10200,
      litres: 5, // Partial fill
      totalPrice: 625,
      isFullTank: false,
    },
    {
      id: '3',
      bikeId: 'b1',
      date: '2026-10-10',
      odometer: 10600,
      litres: 10, // Full fill. Total fuel consumed since #1 = 5 + 10 = 15L over 600km = 40 km/l
      totalPrice: 1250,
      isFullTank: true,
    },
  ];

  const mileages = calculateFuelMileages(entries);
  assert.equal(mileages.get('1'), null);
  assert.equal(mileages.get('2'), null, 'Partial fills have null mileage');
  assert.equal(mileages.get('3'), 40.0, '600km / 15L = 40 km/l');
});

test('calculateServiceUrgency identifies green, yellow, and red statuses', () => {
  const now = new Date('2026-11-09T00:00:00Z');

  // Case 1: Fresh service, 2500 km interval, 90 days
  const itemGood: ServiceItem = {
    id: 's1',
    bikeId: 'b1',
    nameEn: 'Engine Oil',
    nameBn: 'ইঞ্জিন অয়েল',
    kmInterval: 2500,
    dayInterval: 90,
    lastServiceKm: 10000,
    lastServiceDate: '2026-11-01',
  };
  const urgencyGood = calculateServiceUrgency(itemGood, 10200, now);
  assert.equal(urgencyGood.status, 'green');
  assert.equal(urgencyGood.kmRemaining, 2300);
  assert.equal(urgencyGood.isOverdue, false);

  // Case 2: Due soon by km (under 200 km left)
  const itemDueKm: ServiceItem = {
    id: 's2',
    bikeId: 'b1',
    nameEn: 'Chain Lube',
    nameBn: 'চেইন লুব',
    kmInterval: 600,
    dayInterval: 14,
    lastServiceKm: 10000,
    lastServiceDate: '2026-11-05',
  };
  const urgencyYellow = calculateServiceUrgency(itemDueKm, 10450, now); // 150 km left
  assert.equal(urgencyYellow.status, 'yellow');
  assert.equal(urgencyYellow.kmRemaining, 150);

  // Case 3: Overdue by km
  const itemOverdueKm: ServiceItem = {
    id: 's3',
    bikeId: 'b1',
    nameEn: 'Air Filter',
    nameBn: 'এয়ার ফিল্টার',
    kmInterval: 6000,
    lastServiceKm: 5000,
    lastServiceDate: '2026-01-01',
  };
  const urgencyRedKm = calculateServiceUrgency(itemOverdueKm, 11200, now); // 11000 due, 11200 current -> -200
  assert.equal(urgencyRedKm.status, 'red');
  assert.equal(urgencyRedKm.isOverdue, true);

  // Case 4: Overdue by days even if km is not reached
  const itemOverdueDays: ServiceItem = {
    id: 's4',
    bikeId: 'b1',
    nameEn: 'Engine Oil',
    nameBn: 'ইঞ্জিন অয়েল',
    kmInterval: 2500,
    dayInterval: 90,
    lastServiceKm: 10000,
    lastServiceDate: '2026-05-01', // over 180 days ago
  };
  const urgencyRedDays = calculateServiceUrgency(itemOverdueDays, 10500, now);
  assert.equal(urgencyRedDays.status, 'red');
  assert.equal(urgencyRedDays.isOverdue, true);
});

test('checkMileageDropAlert triggers when latest mileage drops >15%', () => {
  const entries: FuelEntry[] = [
    { id: '1', bikeId: 'b1', date: '2026-09-01', odometer: 10000, litres: 10, totalPrice: 1250, isFullTank: true },
    { id: '2', bikeId: 'b1', date: '2026-09-15', odometer: 10450, litres: 10, totalPrice: 1250, isFullTank: true }, // 45 km/l
    { id: '3', bikeId: 'b1', date: '2026-10-01', odometer: 10900, litres: 10, totalPrice: 1250, isFullTank: true }, // 45 km/l
    { id: '4', bikeId: 'b1', date: '2026-10-20', odometer: 11340, litres: 10, totalPrice: 1250, isFullTank: true }, // 44 km/l
    { id: '5', bikeId: 'b1', date: '2026-11-05', odometer: 11690, litres: 10, totalPrice: 1250, isFullTank: true }, // 35 km/l -> >20% drop from ~44.6
  ];

  const alert = checkMileageDropAlert(entries, new Date('2026-11-09T00:00:00Z'));
  assert.equal(alert.hasAlert, true);
  assert.equal(alert.latestMileage, 35.0);
  assert.ok(alert.dropPercentage > 15, `Drop percentage was ${alert.dropPercentage}%`);
});

test('calculateMonthlyReports aggregates month totals and cost per km', () => {
  const bike: Bike = {
    id: 'b1',
    name: 'Yamaha FZ-S',
    model: '150cc',
    initialOdometer: 10000,
    currentOdometer: 10800,
    createdAt: '2026-09-01',
  };

  const fuelEntries: FuelEntry[] = [
    { id: '1', bikeId: 'b1', date: '2026-10-05', odometer: 10400, litres: 10, totalPrice: 1250, isFullTank: true },
    { id: '2', bikeId: 'b1', date: '2026-10-25', odometer: 10800, litres: 10, totalPrice: 1250, isFullTank: true },
  ];

  const serviceLogs: ServiceLog[] = [
    { id: 's1', bikeId: 'b1', serviceItemId: 'item1', serviceItemName: 'Engine Oil', date: '2026-10-15', odometer: 10600, cost: 750 },
  ];

  const reports = calculateMonthlyReports(fuelEntries, serviceLogs, bike);
  assert.equal(reports.length, 1);
  const oct = reports[0];
  assert.equal(oct.monthKey, '2026-10');
  assert.equal(oct.totalLitres, 20);
  assert.equal(oct.fuelCost, 2500);
  assert.equal(oct.serviceCost, 750);
  assert.equal(oct.totalCost, 3250);
  assert.equal(oct.totalKm, 800); // Full bike odometer distance ridden (10000 -> 10800)
  assert.equal(oct.avgMileage, 40.0); // 400 / 10L = 40 (strictly verified full-tank span)
  assert.equal(oct.costPerKm, 5.0); // (1250 consumed fuel + 750 service) / 400 = 5.00
});

test('calculateMonthlyReports accurately computes Gixxer user scenario (8850 to 8995 km)', () => {
  const bike: Bike = {
    id: 'b_gixxer',
    name: 'Gixxer monoton',
    model: '155cc',
    initialOdometer: 0,
    currentOdometer: 8995,
    createdAt: '2026-11-01',
    odometerResetAt: '2026-11-10T12:00:00Z',
  };

  const fuelEntries: FuelEntry[] = [
    { id: 'f1', bikeId: 'b_gixxer', date: '2026-11-01', odometer: 8850, litres: 9.09, totalPrice: 1500, isFullTank: false },
    { id: 'f2', bikeId: 'b_gixxer', date: '2026-11-10', odometer: 8995, litres: 3.0, totalPrice: 495, isFullTank: false },
  ];

  const reports = calculateMonthlyReports(fuelEntries, [], bike);
  assert.equal(reports.length, 1);
  const nov = reports[0];

  assert.equal(nov.monthKey, '2026-11');
  assert.equal(nov.fuelCost, 1995, 'All fuel entries in November must be summed (1500 + 495 = 1995)');
  assert.equal(nov.totalLitres, 12.09, 'Total litres must sum both fills (9.09 + 3.0 = 12.09)');
  assert.equal(nov.totalKm, 145, 'Distance between 8850 and 8995 must be 145 km, never 8995 km');
  assert.equal(nov.avgMileage, 48.3, '145 km / 3.0 L = 48.3 km/L (realistic motorcycle mileage)');
  assert.equal(nov.costPerKm, 3.41, '495 BDT / 145 km = 3.41 BDT/km');

  const lifetime = calculateLifetimeStats(bike, fuelEntries, []);
  assert.equal(lifetime.totalDistance, 145);
  assert.equal(lifetime.totalFuelCost, 1995);
  assert.equal(lifetime.totalLitres, 12.09);
  assert.equal(lifetime.avgMileage, 48.3);
  assert.equal(lifetime.costPerKm, 3.41);
});

test('autoSyncServicesForOdometerChange auto-syncs uninitialized, forward, and downward odo changes', () => {
  const bikeAtZero: Bike = {
    id: 'b1',
    name: 'Gixxer',
    model: '155cc',
    initialOdometer: 0,
    currentOdometer: 0,
    createdAt: '2026-11-01',
  };

  const zeroItems: ServiceItem[] = [
    {
      id: 's1',
      bikeId: 'b1',
      nameEn: 'Engine Oil',
      nameBn: 'ইঞ্জিন অয়েল',
      kmInterval: 2500,
      lastServiceKm: 0,
      lastServiceDate: '2026-11-01',
    },
    {
      id: 's2',
      bikeId: 'b1',
      nameEn: 'Chain Lube',
      nameBn: 'চেইন লুব',
      kmInterval: 600,
      lastServiceKm: 0,
      lastServiceDate: '2026-11-01',
    },
  ];

  // 1. Uninitialized 0-km bike jumps to 8995 km -> auto-syncs baseline without manual prompt
  const syncedInit = autoSyncServicesForOdometerChange(zeroItems, bikeAtZero, 0, 8995, [], '2026-11-16');
  assert.equal(syncedInit.updatedInitialOdo, 8995);
  assert.equal(syncedInit.updatedItems[0].lastServiceKm, 8995);
  assert.equal(syncedInit.updatedItems[1].lastServiceKm, 8995);
  assert.equal(calculateServiceUrgency(syncedInit.updatedItems[0], 8995).kmRemaining, 2500);
  assert.equal(calculateServiceUrgency(syncedInit.updatedItems[1], 8995).kmRemaining, 600);

  // 2. Forward odo update (8995 -> 9195) preserves lastServiceKm & auto-updates remaining km
  const activeBike: Bike = { ...bikeAtZero, initialOdometer: 8995, currentOdometer: 8995 };
  const syncedForward = autoSyncServicesForOdometerChange(syncedInit.updatedItems, activeBike, 8995, 9195, [], '2026-11-16');
  assert.equal(syncedForward.updatedItems[0].lastServiceKm, 8995);
  assert.equal(calculateServiceUrgency(syncedForward.updatedItems[0], 9195).kmRemaining, 2300);
  assert.equal(calculateServiceUrgency(syncedForward.updatedItems[1], 9195).kmRemaining, 400);

  // 3. Downward odo change below lastServiceKm (9195 -> 500) preserves used distance cleanly
  const movedBike: Bike = { ...activeBike, currentOdometer: 9195 };
  const syncedDown = autoSyncServicesForOdometerChange(syncedForward.updatedItems, movedBike, 9195, 500, [], '2026-11-16');
  // Used km was 9195 - 8995 = 200 -> new lastServiceKm = 500 - 200 = 300
  assert.equal(syncedDown.updatedItems[0].lastServiceKm, 300);
  assert.equal(syncedDown.updatedInitialOdo, 500);
  assert.equal(calculateServiceUrgency(syncedDown.updatedItems[0], 500).kmRemaining, 2300);

  // 4. Existing bike with initialOdometer > 0 whose default items were stuck at 0 km -> auto-heals
  const stuckBike: Bike = { ...bikeAtZero, initialOdometer: 1, currentOdometer: 8995 };
  const stuckDefaultItems: ServiceItem[] = zeroItems.map((it) => ({ ...it, isDefault: true }));
  const healed = autoSyncServicesForOdometerChange(stuckDefaultItems, stuckBike, 8995, 8995, [], '2026-11-16');
  assert.equal(healed.changed, true);
  assert.equal(healed.updatedItems[0].lastServiceKm, 8995);
  assert.equal(healed.updatedItems[1].lastServiceKm, 8995);
});

test('isFuelEntryAfterReset accurately distinguishes same-day entries before and after reset', () => {
  const resetAt = '2026-11-16T10:00:00.000Z';
  const beforeReset: FuelEntry = {
    id: 'fuel_1',
    bikeId: 'b1',
    date: '2026-11-16',
    odometer: 8995,
    litres: 3,
    totalPrice: 495,
    isFullTank: false,
    createdAt: '2026-11-16T09:00:00.000Z',
  };
  const afterReset: FuelEntry = {
    id: 'fuel_2',
    bikeId: 'b1',
    date: '2026-11-16',
    odometer: 600,
    litres: 3,
    totalPrice: 495,
    isFullTank: false,
    createdAt: '2026-11-16T10:05:00.000Z',
  };

  assert.equal(isFuelEntryAfterReset(beforeReset, resetAt), false);
  assert.equal(isFuelEntryAfterReset(afterReset, resetAt), true);
});

test('calculateServiceUrgency handles fractional GPS odometer cleanly without float noise', () => {
  const item: ServiceItem = {
    id: 's_frac',
    bikeId: 'b1',
    nameEn: 'Engine Oil',
    nameBn: 'ইঞ্জিন অয়েল',
    kmInterval: 2500,
    lastServiceKm: 8943,
    lastServiceDate: '2026-11-16',
  };
  const urgency = calculateServiceUrgency(item, 8955.5, new Date('2026-11-16T12:00:00Z'));
  assert.equal(urgency.kmRemaining, 2487.5);
  assert.equal(urgency.status, 'green');
  assert.ok(urgency.statusTextEn.includes('2487.5 km'));
});

test('calculateMonthlyReports and calculateLifetimeStats incorporate GPS rideHistory without fuel entries', () => {
  const bike: Bike = {
    id: 'b_gps',
    name: 'GPS Bike',
    model: '150cc',
    initialOdometer: 8943,
    currentOdometer: 8955.5,
    createdAt: '2026-11-16',
  };

  const rides: RideRecord[] = [
    {
      id: 'ride_1',
      bikeId: 'b_gps',
      date: '2026-11-16',
      startTime: '2026-11-16T08:00:00.000Z',
      endTime: '2026-11-16T08:30:00.000Z',
      distanceKm: 12.5,
      durationSec: 1800,
      avgSpeedKmh: 25,
      maxSpeedKmh: 48,
      startLocation: { lat: 23.75, lng: 90.39 },
      endLocation: { lat: 23.81, lng: 90.41 },
      route: [],
      odometerBefore: 8943,
      odometerAfter: 8955.5,
      odometerApplied: true,
      createdAt: '2026-11-16T08:30:00.000Z',
    },
  ];

  const monthly = calculateMonthlyReports([], [], bike, rides);
  assert.equal(monthly.length, 1);
  assert.equal(monthly[0].monthKey, '2026-11');
  assert.equal(monthly[0].totalKm, 12.5);

  const lifetime = calculateLifetimeStats(bike, [], [], rides);
  assert.equal(lifetime.totalDistance, 12.5);
  assert.equal(lifetime.costPerKm, 0, 'Cost per km must stay 0 when no fuel entries exist');
});

test('calculateMonthlyReports and calculateLifetimeStats do not divide historical service bills by short GPS rides when no fuel is logged', () => {
  const bike: Bike = {
    id: 'b_service_only',
    name: 'Gixxer monoton',
    model: '155cc',
    initialOdometer: 8967,
    currentOdometer: 8972,
    createdAt: '2026-05-01',
  };

  const serviceLogs: ServiceLog[] = [
    {
      id: 'srv_sep',
      bikeId: 'b_service_only',
      serviceItemId: 'item_1',
      serviceItemName: 'Master Service',
      date: '2026-09-15',
      odometer: 8500,
      cost: 1650,
    },
  ];

  const rides: RideRecord[] = [
    {
      id: 'ride_nov',
      bikeId: 'b_service_only',
      date: '2026-11-18',
      startTime: '2026-11-18T14:29:00.000Z',
      endTime: '2026-11-18T14:51:34.000Z',
      distanceKm: 5.0,
      durationSec: 1354,
      avgSpeedKmh: 13.3,
      maxSpeedKmh: 38,
      startLocation: { lat: 23.793, lng: 90.405 },
      endLocation: { lat: 23.818, lng: 90.397 },
      route: [],
      odometerBefore: 8967,
      odometerAfter: 8972,
      odometerApplied: true,
      createdAt: '2026-11-18T14:51:34.000Z',
    },
  ];

  const monthly = calculateMonthlyReports([], serviceLogs, bike, rides);
  const nov = monthly.find((m) => m.monthKey === '2026-11');
  assert.ok(nov);
  assert.equal(nov.costPerKm, 0);

  const lifetime = calculateLifetimeStats(bike, [], serviceLogs, rides);
  assert.equal(lifetime.totalServiceCost, 1650);
  assert.equal(lifetime.totalFuelCost, 0);
  assert.equal(lifetime.costPerKm, 0, 'Must not show 330 BDT/km when user has logged zero fuel');
});

test('first-ever full tank fill (9159 km, 10.06 L) acts strictly as baseline and does not fabricate 31.4 km/L from prior odometer', () => {
  const bike: Bike = {
    id: 'b_gixxer_real',
    name: 'Gixxer monoton',
    model: '155cc',
    initialOdometer: 8843,
    currentOdometer: 9159,
    createdAt: '2026-11-01',
  };

  const firstFullFill: FuelEntry[] = [
    {
      id: 'f_first',
      bikeId: 'b_gixxer_real',
      date: '2026-11-29',
      odometer: 9159,
      litres: 10.06,
      totalPrice: 1660,
      isFullTank: true,
    },
  ];

  const rides: RideRecord[] = [
    {
      id: 'r1',
      bikeId: 'b_gixxer_real',
      date: '2026-11-28',
      startTime: '2026-11-28T08:00:00.000Z',
      endTime: '2026-11-28T09:00:00.000Z',
      distanceKm: 52.46,
      durationSec: 3600,
      avgSpeedKmh: 26,
      maxSpeedKmh: 55,
      startLocation: { lat: 23.75, lng: 90.39 },
      endLocation: { lat: 23.85, lng: 90.41 },
      route: [],
      odometerBefore: 9106.54,
      odometerAfter: 9159,
      odometerApplied: true,
      createdAt: '2026-11-28T09:00:00.000Z',
    },
  ];

  const monthly1 = calculateMonthlyReports(firstFullFill, [], bike, rides);
  assert.equal(monthly1.length, 1);
  assert.equal(monthly1[0].fuelCost, 1660);
  assert.equal(monthly1[0].totalLitres, 10.06);
  assert.equal(monthly1[0].totalKm, 316, 'Total monthly distance reflects full odometer span (9159 - 8843 = 316 km)');
  assert.equal(monthly1[0].avgMileage, 0, 'First full tank must show 0 (-) until 2nd full tank');
  assert.equal(monthly1[0].costPerKm, 0, 'First full tank must not show fabricated cost per km');

  const lifetime1 = calculateLifetimeStats(bike, firstFullFill, [], rides);
  assert.equal(lifetime1.totalDistance, 316, 'Lifetime total distance reflects full odometer span (316 km)');
  assert.equal(lifetime1.avgMileage, 0);
  assert.equal(lifetime1.costPerKm, 0);
  assert.equal(lifetime1.totalFuelCost, 1660);

  // Now user rides 450 km and fills 2nd full tank (10.0 L at 9609 km)
  const twoFullFills: FuelEntry[] = [
    ...firstFullFill,
    {
      id: 'f_second',
      bikeId: 'b_gixxer_real',
      date: '2026-12-10',
      odometer: 9609,
      litres: 10.0,
      totalPrice: 1650,
      isFullTank: true,
    },
  ];
  const bikeAfter2nd = { ...bike, currentOdometer: 9609 };

  const monthly2 = calculateMonthlyReports(twoFullFills, [], bikeAfter2nd, rides);
  const nov2 = monthly2.find((m) => m.monthKey === '2026-11');
  const dec = monthly2.find((m) => m.monthKey === '2026-12');
  assert.ok(nov2);
  assert.ok(dec);
  assert.equal(nov2.totalKm, 316);
  assert.equal(dec.totalKm, 450);
  assert.equal(dec.avgMileage, 45.0, '2nd full tank computes exact 450 / 10 = 45.0 km/L');
  assert.equal(dec.costPerKm, 3.67, '1650 / 450 = 3.67 BDT/km');

  const lifetime2 = calculateLifetimeStats(bikeAfter2nd, twoFullFills, [], rides);
  assert.equal(lifetime2.totalDistance, 766, 'Lifetime distance sums Nov (316) + Dec (450) = 766 km');
  assert.equal(lifetime2.avgMileage, 45.0);
  assert.equal(lifetime2.costPerKm, 3.67);
});

test('manual Update Odo immediately increases Total Distance and Monthly Ride without fabricating mileage', () => {
  // Case 1: User has 1 baseline fuel fill at 9159 km and manually updates odometer to 9200 km (+41 km)
  const bikeSameMonth: Bike = {
    id: 'b_manual',
    name: 'Gixxer monoton',
    model: '155cc',
    initialOdometer: 8843,
    currentOdometer: 9200,
    createdAt: '2026-11-01',
    lastOdometerUpdatedAt: '2026-11-30',
  };

  const oneFill: FuelEntry[] = [
    {
      id: 'f1',
      bikeId: 'b_manual',
      date: '2026-11-29',
      odometer: 9159,
      litres: 10.06,
      totalPrice: 1660,
      isFullTank: true,
    },
  ];

  const rides: RideRecord[] = [
    {
      id: 'r1',
      bikeId: 'b_manual',
      date: '2026-11-28',
      startTime: '2026-11-28T08:00:00.000Z',
      endTime: '2026-11-28T09:00:00.000Z',
      distanceKm: 52.46,
      durationSec: 3600,
      avgSpeedKmh: 26,
      maxSpeedKmh: 55,
      startLocation: { lat: 23.75, lng: 90.39 },
      endLocation: { lat: 23.85, lng: 90.41 },
      route: [],
      odometerBefore: 9106.54,
      odometerAfter: 9159,
      odometerApplied: true,
      createdAt: '2026-11-28T09:00:00.000Z',
    },
  ];

  const monthlySame = calculateMonthlyReports(oneFill, [], bikeSameMonth, rides);
  assert.equal(monthlySame.length, 1);
  assert.equal(monthlySame[0].totalKm, 357, '316 + 41 manual km = 357 km in Nov');
  assert.equal(monthlySame[0].avgMileage, 0);
  assert.equal(monthlySame[0].costPerKm, 0);

  const lifetimeSame = calculateLifetimeStats(bikeSameMonth, oneFill, [], rides);
  assert.equal(lifetimeSame.totalDistance, 357);
  assert.equal(lifetimeSame.avgMileage, 0);
  assert.equal(lifetimeSame.costPerKm, 0);

  // Case 2: Manual Update Odo happens in a brand-new month (2026-12) before any Dec fuel/GPS
  const bikeNextMonth: Bike = {
    ...bikeSameMonth,
    lastOdometerUpdatedAt: '2026-12-02',
  };
  const monthlyNext = calculateMonthlyReports(oneFill, [], bikeNextMonth, rides);
  const nov = monthlyNext.find((m) => m.monthKey === '2026-11');
  const dec = monthlyNext.find((m) => m.monthKey === '2026-12');
  assert.ok(nov);
  assert.ok(dec);
  assert.equal(nov.totalKm, 316, 'Nov retains 316 km up to Nov fuel entry');
  assert.equal(dec.totalKm, 41, 'Dec receives the +41 km manual odometer increase');
  assert.equal(dec.avgMileage, 0);
  assert.equal(dec.costPerKm, 0);

  // Case 3: Pure manual Update Odo with zero fuel entries and zero GPS rides
  const bikeManualOnly: Bike = {
    id: 'b_manual_only',
    name: 'FZ-S',
    model: '150cc',
    initialOdometer: 5000,
    currentOdometer: 5120,
    createdAt: '2026-11-01',
    lastOdometerUpdatedAt: '2026-11-29',
  };
  const monthlyOnly = calculateMonthlyReports([], [], bikeManualOnly, []);
  assert.equal(monthlyOnly.length, 1);
  assert.equal(monthlyOnly[0].totalKm, 120);
  assert.equal(monthlyOnly[0].avgMileage, 0);
  assert.equal(monthlyOnly[0].costPerKm, 0);

  const lifetimeOnly = calculateLifetimeStats(bikeManualOnly, [], [], []);
  assert.equal(lifetimeOnly.totalDistance, 120);
  assert.equal(lifetimeOnly.avgMileage, 0);
  assert.equal(lifetimeOnly.costPerKm, 0);
});



