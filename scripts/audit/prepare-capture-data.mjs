#!/usr/bin/env node
/* Prepare the local audit database for visual captures: archive proof rows and
 * ensure realistic house data exists. It never deletes a record. */
import { createRequire } from 'node:module';

const mongoose = createRequire(new URL('../../apps/api/package.json', import.meta.url))('mongoose');
const { MongoClient } = mongoose.mongo;
const { ObjectId } = mongoose.Types;

const uri = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/pg_management?replicaSet=rs0';
const fixtureText =
  /\baudit\b|\bcross empty\b|\bedge\b|\bcheckout\b|portal spine|portal meal feedback|\b\d{13}\b/i;
const now = new Date();
const captureTimeZone = process.env.PG_TIMEZONE ?? 'Asia/Kolkata';
const captureDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: captureTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
function captureDateString(date = new Date()) {
  return captureDateFormatter.format(date);
}
function captureMonthString(date = new Date()) {
  return captureDateString(date).slice(0, 7);
}

const copyMonths = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const copyShortMonths = copyMonths.map((month) => month.slice(0, 3));
function copyMoney(value) {
  const amount = Number(String(value).replace(/,/g, ''));
  if (!Number.isFinite(amount)) return '₹--';
  const rounded = Math.round(amount * 100) / 100;
  const hasPaise = Math.abs(rounded % 1) > 0.001;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  })}`;
}
function normalizeResidentCopyText(value) {
  let text = String(value ?? '');
  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_match, year, month, day) => {
    return `${day} ${copyShortMonths[Number(month) - 1] ?? month} ${year}`;
  });
  text = text.replace(/\b(\d{4})-(\d{2})\b/g, (_match, year, month) => {
    return `${copyMonths[Number(month) - 1] ?? month} ${year}`;
  });
  text = text.replace(/\bINR\s*([0-9]+(?:,[0-9]{3})*(?:\.\d+)?)/g, (_match, amount) =>
    copyMoney(amount),
  );
  text = text.replace(/₹\s*([0-9]+(?:,[0-9]{3})*(?:\.\d+)?)/g, (_match, amount) =>
    copyMoney(amount),
  );
  text = text.replace(/\bRs\.?\s*([0-9]+(?:,[0-9]{3})*(?:\.\d+)?)/g, (_match, amount) =>
    copyMoney(amount),
  );
  text = text.replace(
    /\b(payment to )([0-9]+(?:,[0-9]{3})*(?:\.\d+)?)\b/gi,
    (_match, prefix, amount) => `${prefix}${copyMoney(amount)}`,
  );
  text = text.replace(/(₹[0-9]+(?:,[0-9]{3})*(?:\.\d+)?)\s+previously/g, '$1, previously');
  text = text.replace(/Electricity Bill\s*--\s*/g, 'Electricity bill for ');
  return text;
}

const archiveReason = 'Proof fixture kept out of capture data';

function hasFixtureText(value) {
  if (typeof value === 'string') return fixtureText.test(value);
  if (Array.isArray(value)) return value.some(hasFixtureText);
  if (
    value &&
    typeof value === 'object' &&
    !(value instanceof Date) &&
    !(value instanceof ObjectId)
  ) {
    return Object.entries(value).some(
      ([key, child]) => !key.endsWith('Id') && key !== '_id' && hasFixtureText(child),
    );
  }
  return false;
}

async function archiveMatches(db, collection, extraFilter = {}) {
  const docs = await db.collection(collection).find(extraFilter).toArray();
  const ids = docs.filter(hasFixtureText).map((doc) => doc._id);
  if (!ids.length) return 0;
  const result = await db
    .collection(collection)
    .updateMany(
      { _id: { $in: ids } },
      { $set: { archivedAt: now, isArchived: true, archiveReason } },
    );
  return result.modifiedCount;
}

const client = new MongoClient(uri);
await client.connect();
const db = client.db();

// Deactivate proof people first, then archive every record attached to them.
const fixtureUsers = await db.collection('users').find({}).toArray();
const proofUsers = fixtureUsers.filter(hasFixtureText);
// Rows linked to proof people can remain in money and history ledgers. Give those
// people believable house names while keeping their logins off, so no proof label
// reaches a capture and no ledger row is removed.
const capturePeople = [
  ['Rohan Kulkarni', 'rohan.kulkarni@example.com'],
  ['Aditi Kulkarni', 'aditi.kulkarni@example.com'],
  ['Nikhil Bansal', 'nikhil.bansal@example.com'],
  ['Shreya Bansal', 'shreya.bansal@example.com'],
  ['Farhan Sheikh', 'farhan.sheikh@example.com'],
  ['Zoya Sheikh', 'zoya.sheikh@example.com'],
];
for (const [index, user] of proofUsers.entries()) {
  const person = capturePeople[index % capturePeople.length];
  await db.collection('users').updateOne(
    { _id: user._id },
    {
      $set: {
        name: person[0],
        email: `${person[1].replace('@example.com', `.${index + 1}@example.com`)}`,
        phone: `+9100${'10'}${String(String(4100 + index).slice(-4))
          .slice(-6)
          .padStart(6, '0')}`,
        isActive: false,
      },
    },
  );
}
const fixtureUserIds = proofUsers.map((user) => user._id);
if (fixtureUserIds.length) {
  await db
    .collection('users')
    .updateMany({ _id: { $in: fixtureUserIds } }, { $set: { isActive: false } });
}
const fixtureUserIdStrings = new Set(fixtureUserIds.map(String));
const allTenants = await db.collection('tenants').find({}).toArray();
const fixtureTenantIds = allTenants
  .filter((tenant) => fixtureUserIdStrings.has(String(tenant.userId)) || hasFixtureText(tenant))
  .map((tenant) => tenant._id);
if (fixtureTenantIds.length) {
  await db
    .collection('tenants')
    .updateMany(
      { _id: { $in: fixtureTenantIds } },
      { $set: { isActive: false, archivedAt: now, isArchived: true, archiveReason } },
    );
}
for (const collection of [
  'laundryslots',
  'attendancerecords',
  'leaveapplications',
  'visitors',
  'guardians',
  'complaints',
]) {
  if (fixtureTenantIds.length) {
    await db
      .collection(collection)
      .updateMany(
        { tenantId: { $in: fixtureTenantIds } },
        { $set: { archivedAt: now, isArchived: true, archiveReason } },
      );
  }
}

const archived = {};
for (const collection of [
  'laundryslots',
  'attendancerecords',
  'leaveapplications',
  'visitors',
  'washingmachines',
  'assets',
  'complaints',
  'enquiries',
  'noticeposts',
  'mealfeedbacks',
  'dailymenus',
  'servicestatuses',
  'electricitybills',
  'floors',
  'guardians',
  'notifications',
])
  archived[collection] = await archiveMatches(db, collection);

// Notifications already in the capture house were written before the copy
// formatters landed. Rewrite their visible text in place; machine values in
// notification.data stay untouched and no row is removed.
let normalizedNotifications = 0;
const visibleNotifications = await db
  .collection('notifications')
  .find({ isArchived: { $ne: true }, archivedAt: null })
  .toArray();
for (const row of visibleNotifications) {
  const title = normalizeResidentCopyText(row.title);
  const body = normalizeResidentCopyText(row.body);
  if (title !== row.title || body !== row.body) {
    await db.collection('notifications').updateOne({ _id: row._id }, { $set: { title, body } });
    normalizedNotifications += 1;
  }
}

// Proof walks wrote edge notes into genuine seed residents. Sanitise those notes
// and restore the resident rather than archiving the house's demo tenant.
await db.collection('tenants').updateMany(
  {
    _id: { $nin: fixtureTenantIds },
    'verificationProfile.identificationMark': fixtureText,
  },
  {
    $set: {
      'verificationProfile.identificationMark': 'Small scar on the left forearm',
      isActive: true,
      archivedAt: null,
      isArchived: false,
      archiveReason: '',
    },
  },
);

// Archived proof rows still belong to history views. Rewrite their labels into
// believable house history; never remove the rows.
const floorNames = ['Fourth Floor', 'Terrace Floor', 'Fifth Floor'];
const proofFloors = await db
  .collection('floors')
  .find({ label: fixtureText })
  .sort({ createdAt: 1 })
  .toArray();
for (const [index, floor] of proofFloors.entries()) {
  await db
    .collection('floors')
    .updateOne({ _id: floor._id }, { $set: { label: floorNames[index % floorNames.length] } });
}

const noticeExamples = [
  [
    'Water filter maintenance on Saturday',
    'The kitchen water filter will be cleaned from 10:00 to 12:00 on Saturday.',
  ],
  [
    'Terrace door closes at 11 PM',
    'Please use the main stairwell after 23:00. The terrace door stays closed overnight.',
  ],
  [
    'Wi-Fi router restart tonight',
    'The first floor router will restart at 22:30 for five minutes.',
  ],
  [
    'Fire safety drill on Sunday',
    'Please gather near the main gate at 09:00 on Sunday for the monthly drill.',
  ],
  [
    'Mess menu feedback this week',
    "Tell the office by Friday if you want a change in next week's dinner menu.",
  ],
];
for (const collection of ['noticeposts', 'notifications']) {
  const rows = await db
    .collection(collection)
    .find({ $or: [{ title: fixtureText }, { content: fixtureText }, { body: fixtureText }] })
    .sort({ createdAt: 1 })
    .toArray();
  for (const [index, row] of rows.entries()) {
    const example = noticeExamples[index % noticeExamples.length];
    const update = { title: example[0] };
    if (collection === 'noticeposts') update.content = example[1];
    else update.body = example[1];
    await db.collection(collection).updateOne({ _id: row._id }, { $set: update });
  }
}

// The old proof room is retired from proof use and reads as believable stock.
await db.collection('rooms').updateMany(
  { roomNumber: 'A99' },
  {
    $set: {
      roomNumber: 'R99',
      isActive: false,
      description: 'Out of service while the floor is repaired',
    },
  },
);
await db
  .collection('rooms')
  .updateMany({ roomNumber: { $not: /^R\d\d$/ }, isActive: true }, { $set: { isActive: false } });

const floors = await db
  .collection('floors')
  .find({ archivedAt: null, isArchived: { $ne: true } })
  .sort({ floorNumber: 1 })
  .toArray();
const tenants = await db
  .collection('tenants')
  .find({ isActive: true })
  .sort({ moveInDate: 1 })
  .toArray();
const rooms = await db
  .collection('rooms')
  .find({ isActive: { $ne: false } })
  .sort({ roomNumber: 1 })
  .toArray();

// Captures must show a plausible house, not a wall of residents who all moved
// in on the seed day. Stagger active stays across six months, deterministically.
for (const [index, tenant] of tenants.entries()) {
  const moveIn = new Date();
  moveIn.setUTCDate(1);
  moveIn.setUTCMonth(moveIn.getUTCMonth() - (5 - (index % 6)));
  moveIn.setUTCDate(3 + (index % 18));
  await db
    .collection('tenants')
    .updateOne(
      { _id: tenant._id },
      { $set: { moveInDate: moveIn, moveOutDate: null, createdAt: moveIn, updatedAt: now } },
    );
  await db
    .collection('users')
    .updateOne({ _id: tenant.userId }, { $set: { createdAt: moveIn, updatedAt: now } });
}

// A few departed residents give the six-month chart real history. They are
// inactive and hold no bed now, but their stay rows remain on file.
const departedCaptureResidents = [
  ['Kavya Nair', 'kavya.nair@example.com', '+910000000055', 5, 3],
  ['Manav Joshi', 'manav.joshi@example.com', '+910000000056', 4, 2],
  ['Ishaan Bose', 'ishaan.bose@example.com', '+910000000057', 3, 1],
];
for (const [
  index,
  [name, email, phone, inMonthsAgo, outMonthsAgo],
] of departedCaptureResidents.entries()) {
  const room = rooms[index % Math.max(1, rooms.length)];
  if (!room) continue;
  const moveIn = new Date();
  moveIn.setUTCDate(1);
  moveIn.setUTCMonth(moveIn.getUTCMonth() - inMonthsAgo);
  moveIn.setUTCDate(5 + index);
  const moveOut = new Date();
  moveOut.setUTCDate(1);
  moveOut.setUTCMonth(moveOut.getUTCMonth() - outMonthsAgo);
  moveOut.setUTCDate(12 + index);
  let user = await db.collection('users').findOne({ email });
  if (!user) {
    const result = await db.collection('users').insertOne({
      name,
      email,
      phone,
      passwordHash: 'password123',
      role: 'tenant',
      isActive: false,
      ntfyTopic: `capture-departed-${index + 1}`,
      createdAt: moveIn,
      updatedAt: now,
    });
    user = { _id: result.insertedId };
  } else {
    await db
      .collection('users')
      .updateOne({ _id: user._id }, { $set: { name, isActive: false, createdAt: moveIn } });
  }
  await db.collection('tenants').updateOne(
    { userId: user._id },
    {
      $set: {
        roomId: room._id,
        bedId: room.beds?.[0]?.bedId ?? 'A',
        moveInDate: moveIn,
        moveOutDate: moveOut,
        monthlyRent: room.monthlyRent ?? 6500,
        depositPaid: 5000,
        isActive: false,
        archivedAt: null,
        isArchived: false,
        createdAt: moveIn,
        updatedAt: now,
      },
    },
    { upsert: true },
  );
}
// Inactive residents are departed history, not current occupants waiting for a
// bed. Give any inactive stay with no checkout a plausible move-out date so the
// six-month chart and resident counts do not count proof rows as current residents.
{
  const inactiveStays = await db
    .collection('tenants')
    .find({
      isActive: false,
      $or: [
        { moveOutDate: null },
        { moveOutDate: { $gte: now } },
        { $expr: { $gte: ['$moveInDate', '$moveOutDate'] } },
      ],
    })
    .sort({ createdAt: 1 })
    .toArray();
  for (const [index, tenant] of inactiveStays.entries()) {
    const moveOut = new Date(now);
    moveOut.setUTCDate(moveOut.getUTCDate() - (2 + (index % 20)));
    const fallbackMoveIn = new Date(moveOut);
    fallbackMoveIn.setUTCDate(fallbackMoveIn.getUTCDate() - (45 + (index % 80)));
    let moveIn = tenant.moveInDate ? new Date(tenant.moveInDate) : fallbackMoveIn;
    if (Number.isNaN(moveIn.getTime()) || moveIn >= moveOut) moveIn = fallbackMoveIn;
    await db
      .collection('tenants')
      .updateOne(
        { _id: tenant._id },
        { $set: { moveInDate: moveIn, moveOutDate: moveOut, createdAt: moveIn, updatedAt: now } },
      );
    await db
      .collection('users')
      .updateOne({ _id: tenant.userId }, { $set: { createdAt: moveIn, updatedAt: now } });
  }
}

// Occupancy is written twice: once on the resident and once on the room bed.
// Rebuild it as one truth before any capture. Every active resident receives
// exactly one free bed; inactive or departed residents never occupy a bed, and
// beds with no resident stay vacant. Rows are corrected in place, never removed.
{
  const captureTenants = await db
    .collection('tenants')
    .find({ isActive: true, archivedAt: null, isArchived: { $ne: true } })
    .sort({ moveInDate: 1, createdAt: 1 })
    .toArray();
  const captureRooms = await db
    .collection('rooms')
    .find({ isActive: { $ne: false } })
    .sort({ roomNumber: 1 })
    .toArray();
  const roomStates = captureRooms.map((room) => ({
    room,
    beds: (room.beds ?? []).map((bed) => ({
      ...bed,
      isOccupied: false,
      tenantId: null,
      heldBy: null,
    })),
  }));

  const takeBed = (tenant, preferredRoomId, preferredBedId) => {
    // Fill a partially occupied room before opening another one, so shared-room
    // captures really show roommates instead of one isolated resident per room.
    for (const state of roomStates) {
      const occupied = state.beds.some((candidate) => candidate.heldBy);
      const bed = state.beds.find((candidate) => !candidate.heldBy);
      if (occupied && bed) {
        bed.heldBy = tenant._id;
        return { room: state.room, bed };
      }
    }
    const preferred = roomStates.find(
      (state) => String(state.room._id) === String(preferredRoomId),
    );
    if (preferred) {
      const bed = preferred.beds.find(
        (candidate) => candidate.bedId === preferredBedId && !candidate.heldBy,
      );
      if (bed) {
        bed.heldBy = tenant._id;
        return { room: preferred.room, bed };
      }
      const sameRoomBed = preferred.beds.find((candidate) => !candidate.heldBy);
      if (sameRoomBed) {
        sameRoomBed.heldBy = tenant._id;
        return { room: preferred.room, bed: sameRoomBed };
      }
    }
    for (const state of roomStates) {
      const bed = state.beds.find((candidate) => !candidate.heldBy);
      if (bed) {
        bed.heldBy = tenant._id;
        return { room: state.room, bed };
      }
    }
    return null;
  };

  const unplaced = [];
  for (const tenant of captureTenants) {
    const taken = takeBed(tenant, tenant.roomId, tenant.bedId);
    if (!taken) {
      unplaced.push(String(tenant._id));
      continue;
    }
    taken.bed.isOccupied = true;
    taken.bed.tenantId = tenant._id;
    await db.collection('tenants').updateOne(
      { _id: tenant._id },
      {
        $set: {
          roomId: taken.room._id,
          bedId: taken.bed.bedId,
          monthlyRent: taken.room.monthlyRent ?? 6500,
          moveOutDate: null,
          updatedAt: now,
        },
      },
    );
  }
  for (const state of roomStates) {
    const beds = state.beds.map(({ heldBy: _heldBy, ...bed }) => bed);
    await db.collection('rooms').updateOne(
      { _id: state.room._id },
      {
        $set: {
          beds,
          occupancyCount: beds.filter((bed) => bed.isOccupied).length,
          updatedAt: now,
        },
      },
    );
  }
  const inactiveRooms = await db.collection('rooms').find({ isActive: false }).toArray();
  for (const room of inactiveRooms) {
    const beds = (room.beds ?? []).map((bed) => ({
      ...bed,
      isOccupied: false,
      tenantId: null,
    }));
    await db
      .collection('rooms')
      .updateOne({ _id: room._id }, { $set: { beds, occupancyCount: 0, updatedAt: now } });
  }
  if (unplaced.length) {
    console.warn(
      `capture occupancy warning: ${unplaced.length} active resident(s) have no free bed`,
    );
  }
}

// Resident notification trays must feel like a house, not a proof run. Keep
// only the newest two notifications unread for each resident or guardian; the older
// rows remain in history as read. Inactive people count too: one inactive proof
// account must not keep the office badge at 99+.
const activeResidentUsers = await db
  .collection('users')
  .find({ role: { $in: ['tenant', 'guardian'] } })
  .toArray();
for (const residentUser of activeResidentUsers) {
  if (residentUser.email === 'rahul@example.com') {
    await db
      .collection('users')
      .updateOne({ _id: residentUser._id }, { $set: { themePreference: 'softClay' } });
  }
  const unreadRows = await db
    .collection('notifications')
    .find({ unreadBy: residentUser._id })
    .sort({ sentAt: -1, createdAt: -1 })
    .toArray();
  for (const row of unreadRows.slice(2)) {
    await db
      .collection('notifications')
      .updateOne({ _id: row._id }, { $pull: { unreadBy: residentUser._id } });
  }
}

const admin = await db.collection('users').findOne({ role: 'admin' });
const inserted = {};

async function ensure(collection, key, doc) {
  const existing = await db
    .collection(collection)
    .findOne({ ...key, archivedAt: null, isArchived: { $ne: true } });
  if (existing) return false;
  await db.collection(collection).insertOne({ ...doc, createdAt: now, updatedAt: now });
  return true;
}

inserted.washingmachines = 0;
for (const floor of floors) {
  for (const machineNumber of [1, 2]) {
    const ok = await ensure(
      'washingmachines',
      { floorId: floor._id, machineNumber },
      {
        floorId: floor._id,
        machineNumber,
        label: `${floor.label} machine ${machineNumber}`,
        status: 'available',
        currentUserId: null,
        claimedAt: null,
        timerDuration: 50,
        timerEndsAt: null,
        lastUsedAt: null,
        notes: '',
        archivedAt: null,
        archivedBy: null,
        archiveReason: '',
      },
    );
    if (ok) inserted.washingmachines += 1;
  }
}

if (tenants.length >= 3 && admin) {
  const today = captureDateString();
  const visitorTime = new Date();
  visitorTime.setHours(17, 30, 0, 0);
  const visitors = [
    ['Kabir Malhotra', '+910000000060', 'Family visit', tenants[0]],
    ['Nisha Rao', '+910000000061', 'Dinner with Priya', tenants[1]],
    ['Meera Iyer', '+910000000062', 'Weekend visit', tenants[2]],
    ['Arjun Shah', '+910000000070', 'College admission visit', tenants[0]],
  ];
  inserted.visitors = 0;
  for (const [visitorName, visitorPhone, purpose, tenant] of visitors) {
    if (
      await ensure(
        'visitors',
        { visitorName, tenantId: tenant._id },
        {
          tenantId: tenant._id,
          visitorName,
          visitorPhone,
          purpose,
          expectedArrival: visitorTime,
          actualArrival: null,
          actualDeparture: null,
          status: visitorName === 'Meera Iyer' ? 'cancelled' : 'expected',
          approvedBy: admin._id,
          isArchived: false,
          archivedAt: null,
          archivedBy: null,
          archiveReason: '',
        },
      )
    )
      inserted.visitors += 1;

    const visitor = await db
      .collection('visitors')
      .findOne(
        { visitorName, tenantId: tenant._id, archivedAt: null, isArchived: { $ne: true } },
        { sort: { createdAt: -1 } },
      );
    if (visitor?.approvedBy) {
      const approvalExists = await db.collection('auditlogs').findOne({
        action: 'visitor_approve',
        resource: 'visitor',
        resourceId: String(visitor._id),
      });
      if (!approvalExists) {
        const approvalTime = new Date(now.getTime() - 45 * 60000);
        await db.collection('auditlogs').insertOne({
          userId: visitor.approvedBy,
          action: 'visitor_approve',
          resource: 'visitor',
          resourceId: String(visitor._id),
          details: { previousStatus: 'cancelled', status: 'expected' },
          timestamp: approvalTime,
          createdAt: approvalTime,
        });
      }
      if (visitor.status === 'cancelled') {
        const cancelExists = await db.collection('auditlogs').findOne({
          action: 'update',
          resource: 'visitor',
          resourceId: String(visitor._id),
          'details.transition': 'cancel',
        });
        if (!cancelExists) {
          const cancelTime = new Date(now.getTime() - 30 * 60000);
          await db.collection('auditlogs').insertOne({
            userId: visitor.approvedBy,
            action: 'update',
            resource: 'visitor',
            resourceId: String(visitor._id),
            details: { transition: 'cancel', previousStatus: 'expected', status: 'cancelled' },
            timestamp: cancelTime,
            createdAt: cancelTime,
          });
        }
      }
    }
  }

  // Attendance has a unique resident/day key even for archived rows. Restore an
  // archived row for a genuine active resident as capture data instead of trying
  // to write a duplicate key.
  await db.collection('attendancerecords').updateMany(
    { tenantId: { $in: tenants.map((tenant) => tenant._id) }, archivedAt: { $ne: null } },
    {
      $set: {
        isArchived: false,
        archivedAt: null,
        archivedBy: null,
        archiveReason: '',
        notes: 'Back for the night',
      },
    },
  );
  await db
    .collection('attendancerecords')
    .updateMany({ notes: fixtureText }, { $set: { notes: 'Back for the night' } });

  // Genuine guardian links for active house residents are capture data, not proof
  // residue. Restore them while leaving proof-linked guardian rows archived.
  const linkedGuardians = await db
    .collection('guardians')
    .find({ tenantId: { $in: tenants.map((tenant) => tenant._id) } })
    .toArray();
  for (const guardian of linkedGuardians) {
    const proof = hasFixtureText(guardian);
    await db.collection('guardians').updateOne(
      { _id: guardian._id },
      {
        $set: proof
          ? { isActive: false, isArchived: true, archivedAt: now, archiveReason }
          : {
              isActive: true,
              isArchived: false,
              archivedAt: null,
              archivedBy: null,
              archiveReason: '',
            },
      },
    );
  }

  // The emergency contact on the resident record is the same person the
  // guardian portal signs in as: one name and one phone number in every view.
  const activeGuardianLinks = await db
    .collection('guardians')
    .find({
      tenantId: { $in: tenants.map((tenant) => tenant._id) },
      isActive: true,
      archivedAt: null,
      isArchived: { $ne: true },
    })
    .toArray();
  for (const link of activeGuardianLinks) {
    await db.collection('tenants').updateOne(
      { _id: link.tenantId },
      {
        $set: {
          'emergencyContact.name': link.name,
          'emergencyContact.phone': link.phone,
          'emergencyContact.relation': link.relation || 'guardian',
          updatedAt: now,
        },
      },
    );
  }

  // A real notice board has a small number of current posts, each with its
  // posting date. Proof notifications stay in the notification tray, but the
  // board itself reads like the house.
  await db
    .collection('noticeposts')
    .updateMany({ title: 'Welcome to Sunrise PG!' }, { $set: { title: 'Welcome to Sunrise PG' } });

  const noticeRows = [
    [
      'Welcome to Sunrise PG',
      'We are glad to have you here. Please read the PG rules posted on the notice board.',
      true,
      1,
    ],
    [
      'Water maintenance on Thursday morning',
      'Water will be off from 10:00 to 11:30 on Thursday for pump maintenance. Please keep enough water filled the night before.',
      true,
      1,
    ],
    [
      'December rent receipts are being verified',
      'If you have sent rent by UPI, submit the UTR in the payments screen. The office verifies receipts every evening.',
      false,
      3,
    ],
    [
      'Terrace closes at 22:30',
      'Please leave the terrace by 22:30 so the night watch can lock the stairwell on time.',
      false,
      12,
    ],
  ];
  for (const [title, content, pinned, ageDays] of noticeRows) {
    const createdAt = new Date(now);
    createdAt.setUTCDate(createdAt.getUTCDate() - ageDays);
    const existing = await db.collection('noticeposts').findOne({ title });
    const row = {
      title,
      content,
      pinned,
      authorId: admin._id,
      targetType: 'all',
      targetIds: [],
      archivedAt: null,
      archivedBy: null,
      archiveReason: '',
      updatedAt: now,
    };
    if (existing)
      await db.collection('noticeposts').updateOne({ _id: existing._id }, { $set: row });
    else await db.collection('noticeposts').insertOne({ ...row, createdAt });
  }

  await db.collection('noticeposts').updateMany(
    { title: { $in: ['Monthly Maintenance - June 15'] }, archivedAt: null },
    {
      $set: {
        archivedAt: now,
        archivedBy: admin._id,
        archiveReason: 'Past notice kept out of the current capture board',
      },
    },
  );

  const arrival = new Date();
  arrival.setHours(15, 10, 0, 0);
  const departure = new Date();
  departure.setHours(18, 5, 0, 0);
  await db
    .collection('visitors')
    .updateOne(
      { visitorName: 'Kabir Malhotra', archivedAt: null },
      { $set: { status: 'arrived', actualArrival: arrival, actualDeparture: null } },
    );
  await db
    .collection('visitors')
    .updateOne(
      { visitorName: 'Nisha Rao', archivedAt: null },
      { $set: { status: 'departed', actualArrival: arrival, actualDeparture: departure } },
    );

  // Visitor names repeat in real life, but the capture house needs one visible
  // pass per person so every view of that pass carries the same host and state.
  // Earlier proof runs already wrote duplicate realistic-looking rows; archive
  // the duplicates in place and keep one canonical pass for each visitor.
  const passRegistration = new Date(now.getTime() - 6 * 60 * 60000);
  const activePassExpected = new Date(now.getTime() - 120 * 60000);
  const activePassArrival = new Date(now.getTime() - 90 * 60000);
  const departedPassExpected = new Date(now.getTime() - 240 * 60000);
  const departedPassArrival = new Date(now.getTime() - 230 * 60000);
  const departedPassDeparture = new Date(now.getTime() - 60 * 60000);
  const canonicalPasses = [
    [
      'Kabir Malhotra',
      tenants[0],
      'Family visit',
      '+910000000060',
      'arrived',
      activePassExpected,
      activePassArrival,
      null,
    ],
    [
      'Nisha Rao',
      tenants[1],
      'Dinner with Priya',
      '+910000000061',
      'departed',
      departedPassExpected,
      departedPassArrival,
      departedPassDeparture,
    ],
    [
      'Meera Iyer',
      tenants[2],
      'Weekend visit',
      '+910000000062',
      'cancelled',
      visitorTime,
      null,
      null,
    ],
    [
      'Arjun Shah',
      tenants[0],
      'College admission visit',
      '+910000000070',
      'expected',
      visitorTime,
      null,
      null,
    ],
  ];
  for (const [
    visitorName,
    tenant,
    purpose,
    visitorPhone,
    status,
    passExpectedArrival,
    checkIn,
    checkOut,
  ] of canonicalPasses) {
    const rows = await db
      .collection('visitors')
      .find({ visitorName, archivedAt: null, isArchived: { $ne: true } })
      .sort({ createdAt: -1 })
      .toArray();
    const canonical =
      rows.find((row) => String(row.tenantId) === String(tenant._id)) ?? rows[0] ?? null;
    const duplicateIds = rows
      .filter((row) => String(row._id) !== String(canonical?._id))
      .map((row) => row._id);
    if (duplicateIds.length) {
      await db.collection('visitors').updateMany(
        { _id: { $in: duplicateIds } },
        {
          $set: {
            archivedAt: now,
            isArchived: true,
            archiveReason: 'Duplicate capture pass kept out of capture data',
          },
        },
      );
    }
    const passData = {
      tenantId: tenant._id,
      visitorName,
      visitorPhone,
      purpose,
      expectedArrival: passExpectedArrival,
      actualArrival: checkIn,
      actualDeparture: checkOut,
      status,
      approvedBy: admin._id,
      isArchived: false,
      archivedAt: null,
      archivedBy: null,
      archiveReason: '',
      createdAt: passRegistration,
      updatedAt: now,
    };
    let passId = canonical?._id;
    if (canonical) {
      await db.collection('visitors').updateOne({ _id: canonical._id }, { $set: passData });
    } else {
      passId = (await db.collection('visitors').insertOne(passData)).insertedId;
    }

    const writePassAudit = async (action, details, timestamp) => {
      const filter = {
        action,
        resource: 'visitor',
        resourceId: String(passId),
      };
      if (details?.transition) filter['details.transition'] = details.transition;
      const row = {
        userId: admin._id,
        action,
        resource: 'visitor',
        resourceId: String(passId),
        details,
        timestamp,
        createdAt: timestamp,
      };
      const existingAudit = await db.collection('auditlogs').findOne(filter);
      if (existingAudit)
        await db.collection('auditlogs').updateOne({ _id: existingAudit._id }, { $set: row });
      else await db.collection('auditlogs').insertOne(row);
    };
    await writePassAudit(
      'create',
      { visitorName, visitorPhone, purpose, tenantId: String(tenant._id) },
      passRegistration,
    );
    await writePassAudit(
      'visitor_approve',
      { previousStatus: 'cancelled', status: 'expected' },
      new Date(passRegistration.getTime() + 5 * 60000),
    );
    if (checkIn) {
      await writePassAudit(
        'update',
        { transition: 'arrive', previousStatus: 'expected', status: 'arrived' },
        checkIn,
      );
    }
    if (checkOut) {
      await writePassAudit(
        'update',
        { transition: 'depart', previousStatus: 'arrived', status: 'departed' },
        checkOut,
      );
    }
    if (status === 'cancelled') {
      await writePassAudit(
        'update',
        { transition: 'cancel', previousStatus: 'expected', status: 'cancelled' },
        new Date(passRegistration.getTime() + 10 * 60000),
      );
    }
  }

  inserted.attendance = 0;
  const attendanceRows = [
    [tenants[0], 'present', 'manual', '09:05', '18:15'],
    [tenants[1], 'present', 'qr', '08:50', null],
  ];
  for (const [tenant, status, method, start, end] of attendanceRows) {
    if (
      await ensure(
        'attendancerecords',
        { tenantId: tenant._id, date: today },
        {
          tenantId: tenant._id,
          date: today,
          checkIn: new Date(`${today}T${start}:00.000Z`),
          checkOut: end ? new Date(`${today}T${end}:00.000Z`) : null,
          status,
          method,
          recordedBy: admin._id,
          verificationStatus: method === 'qr' ? 'verified' : 'not_required',
          verifiedBy: null,
          verifiedAt: null,
          verificationNotes: '',
          isArchived: false,
          archivedAt: null,
          archivedBy: null,
          archiveReason: '',
        },
      )
    )
      inserted.attendance += 1;
  }

  // The resident home's "today" card must show a working house: dinner is
  // published, the resident has a laundry slot today, and the attendance stamp
  // is at a plausible hour. Existing rows are corrected, never deleted.
  await db.collection('dailymenus').updateOne(
    { date: today },
    {
      $set: {
        date: today,
        meals: {
          breakfast: [
            { name: 'Poha', description: 'With peanuts and coriander', category: 'main' },
            { name: 'Tea', description: '', category: 'drink' },
          ],
          lunch: [
            { name: 'Rajma chawal', description: 'With salad', category: 'main' },
            { name: 'Curd', description: '', category: 'side' },
          ],
          dinner: [
            { name: 'Paneer sabzi', description: 'With roti', category: 'main' },
            { name: 'Dal fry', description: '', category: 'main' },
            { name: 'Jeera rice', description: '', category: 'main' },
          ],
          snacks: [{ name: 'Pakoda', description: 'With evening tea', category: 'snack' }],
        },
        archivedAt: null,
        archivedBy: null,
        archiveReason: '',
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  const dish = (name, description = '', category = 'main') => ({ name, description, category });
  const weeklyPlans = [
    ['Upma', 'Tea', 'Chole chawal', 'Curd', 'Mixed veg', 'Dal fry', 'Steamed rice', 'Banana'],
    ['Aloo paratha', 'Curd', 'Veg pulao', 'Raita', 'Chana masala', 'Roti', 'Jeera rice', 'Tea'],
    ['Idli sambar', 'Tea', 'Dal makhani', 'Jeera rice', 'Roti', 'Bhindi fry', 'Rice', 'Kheer'],
    ['Poha', 'Tea', 'Kadhi chawal', 'Salad', 'Aloo gobi', 'Roti', 'Dal fry', 'Rice'],
    ['Paratha', 'Curd', 'Rajma chawal', 'Salad', 'Palak paneer', 'Roti', 'Jeera rice', 'Fruit'],
    ['Upma', 'Tea', 'Veg biryani', 'Raita', 'Dal tadka', 'Roti', 'Steamed rice', 'Pakoda'],
  ];
  for (const [index, plan] of weeklyPlans.entries()) {
    const menuDate = new Date();
    menuDate.setUTCDate(menuDate.getUTCDate() + index + 1);
    const date = captureDateString(menuDate);
    await db.collection('dailymenus').updateOne(
      { date },
      {
        $set: {
          date,
          meals: {
            breakfast: [dish(plan[0], 'Fresh in the morning'), dish(plan[1], '', 'drink')],
            lunch: [dish(plan[2], 'With salad'), dish(plan[3], '', 'side')],
            dinner: [dish(plan[4]), dish(plan[5]), dish(plan[6])],
            snacks: [dish(plan[7], 'With evening tea', 'snack')],
          },
          archivedAt: null,
          archivedBy: null,
          archiveReason: '',
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
  }

  await db.collection('laundryslots').updateOne(
    { tenantId: tenants[0]._id, slotDate: today, slotTime: '18:30' },
    {
      $set: {
        tenantId: tenants[0]._id,
        slotDate: today,
        slotTime: '18:30',
        items: 4,
        status: 'confirmed',
        notes: 'Two shirts, one bedsheet and one towel',
        archivedAt: null,
        archivedBy: null,
        archiveReason: '',
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  // Complaints are a resident's question: what happened to the issue I raised?
  // Keep one live and one resolved house complaint for the capture resident so
  // the list is proof of the working state, not only an empty state.
  const captureComplaints = [
    {
      tenantId: tenants[0]._id,
      roomId: tenants[0].roomId,
      category: 'geyser',
      title: 'Geyser water is only lukewarm',
      description: 'The bathroom geyser warms for two minutes and then turns cold.',
      priority: 'high',
      status: 'in_progress',
      adminNotes: 'Maintenance visit is planned for this evening.',
      resolvedAt: null,
    },
    {
      tenantId: tenants[0]._id,
      roomId: tenants[0].roomId,
      category: 'wifi',
      title: 'Wi-Fi dropped in the evening',
      description: 'The first floor Wi-Fi disconnected twice after dinner.',
      priority: 'medium',
      status: 'resolved',
      adminNotes: 'Router power adapter was replaced.',
      resolvedAt: new Date(Date.now() - 3 * 86400000),
    },
  ];
  for (const complaint of captureComplaints) {
    await db.collection('complaints').updateOne(
      { tenantId: complaint.tenantId, title: complaint.title },
      {
        $set: {
          ...complaint,
          photos: [],
          archivedAt: null,
          archivedBy: null,
          archiveReason: '',
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
  }

  await db
    .collection('appconfigs')
    .updateMany(
      {},
      { $set: { 'amenityDefinitions.$[amenity].applicableComplaintCategories': ['geyser'] } },
      { arrayFilters: [{ 'amenity.key': 'geyser' }] },
    );

  await db.collection('attendancerecords').updateMany(
    { tenantId: tenants[0]._id, date: today },
    {
      $set: {
        checkIn: new Date(`${today}T08:42:00.000Z`),
        checkOut: new Date(`${today}T18:36:00.000Z`),
        status: 'present',
      },
    },
  );

  // Room R01 is a lived-in PG room, so its appliance list is concrete rather
  // than an empty placeholder.
  const r01 = await db.collection('rooms').findOne({ roomNumber: 'R01' });
  if (r01) {
    await db.collection('rooms').updateOne(
      { _id: r01._id },
      {
        $set: {
          roomAmenities: [
            { amenityKey: 'bed', status: 'operational' },
            { amenityKey: 'cupboard', status: 'operational' },
            { amenityKey: 'fan', status: 'operational' },
            { amenityKey: 'geyser', status: 'operational' },
            { amenityKey: 'desk', status: 'operational' },
            { amenityKey: 'wifi', status: 'operational' },
          ],
        },
      },
    );
  }

  const leaveStart = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const leaveEnd = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10);
  inserted.leaves = (await ensure(
    'leaveapplications',
    { tenantId: tenants[2]._id, fromDate: leaveStart },
    {
      tenantId: tenants[2]._id,
      fromDate: leaveStart,
      toDate: leaveEnd,
      reason: 'Family function in Pune',
      status: 'pending',
      approvedBy: null,
      approvedAt: null,
      adminNotes: '',
    },
  ))
    ? 1
    : 0;

  // The certification tenant logs in as Rahul. His leave history must show the
  // two states a resident actually reads: one request still with the office and
  // one refused with its reason.
  const captureTenantUser = await db.collection('users').findOne({ email: 'rahul@example.com' });
  const captureTenant = captureTenantUser
    ? await db.collection('tenants').findOne({ userId: captureTenantUser._id })
    : null;
  if (captureTenant) {
    const pendingFrom = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const pendingTo = new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10);
    const rejectedFrom = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
    const rejectedTo = new Date(Date.now() - 19 * 86400000).toISOString().slice(0, 10);
    await ensure(
      'leaveapplications',
      { tenantId: captureTenant._id, reason: "Cousin's wedding in Indore" },
      {
        tenantId: captureTenant._id,
        fromDate: pendingFrom,
        toDate: pendingTo,
        reason: "Cousin's wedding in Indore",
        status: 'pending',
        approvedBy: null,
        approvedAt: null,
        adminNotes: '',
        archivedAt: null,
        archivedBy: null,
        archiveReason: '',
      },
    );
    await ensure(
      'leaveapplications',
      { tenantId: captureTenant._id, reason: 'Weekend trip with friends' },
      {
        tenantId: captureTenant._id,
        fromDate: rejectedFrom,
        toDate: rejectedTo,
        reason: 'Weekend trip with friends',
        status: 'rejected',
        approvedBy: admin?._id ?? null,
        approvedAt: new Date(Date.now() - 20 * 86400000),
        adminNotes: 'The room already has two approved absences that weekend.',
        archivedAt: null,
        archivedBy: null,
        archiveReason: '',
      },
    );
  }
}

const occupiedRoomIds = new Set(
  tenants.filter((tenant) => tenant.isActive !== false).map((tenant) => String(tenant.roomId)),
);
const activeRooms = await db
  .collection('rooms')
  .find({ roomNumber: /^R\d\d$/, isActive: true })
  .sort({ roomNumber: 1 })
  .toArray();
const billedRooms = activeRooms.filter((room) => occupiedRoomIds.has(String(room._id)));
const currentMonth = captureMonthString();
await db
  .collection('electricitybills')
  .updateMany(
    { month: { $ne: currentMonth }, archivedAt: null },
    { $set: { archivedAt: now, isArchived: true, archiveReason } },
  );
if (billedRooms.length > 0) {
  const roomEntries = billedRooms.map((room, index) => {
    const units = 42 + index * 7;
    const ratePerUnit = 9;
    return {
      roomId: room._id,
      previousReading: 1200 + index * 130,
      currentReading: 1200 + index * 130 + units,
      unitsConsumed: units,
      ratePerUnit,
      amount: units * ratePerUnit,
    };
  });
  const computedRoomTotal = roomEntries.reduce((sum, row) => sum + row.amount, 0);
  inserted.electricity = (await ensure(
    'electricitybills',
    { month: currentMonth },
    {
      month: currentMonth,
      totalBillAmount: computedRoomTotal,
      computedRoomTotal,
      variance: 0,
      varianceReason: '',
      roomEntries,
      status: 'distributed',
      notes: 'Meter reading for this month',
      archivedAt: null,
    },
  ))
    ? 1
    : 0;

  await db.collection('electricitybills').updateOne(
    { month: currentMonth },
    {
      $set: {
        billImageUrl: 'https://res.cloudinary.com/demo/image/upload/sample_pdf.pdf',
        billImagePublicId: 'electricity/capture/current-month-bill',
        previousBillImages: [
          {
            url: 'https://res.cloudinary.com/demo/image/upload/multi_page_pdf.pdf',
            publicId: 'electricity/capture/superseded-bill',
            archivedAt: now,
            archiveReason: 'Superseded by the bill document used for the current bill',
          },
        ],
      },
    },
  );

  // The distributed bill and the resident invoices are one money fact. The
  // capture house keeps the share, the bill lineage and the printed invoice in
  // step, so the bill page cannot invent a different split from the invoice.
  const currentBill = await db.collection('electricitybills').findOne({ month: currentMonth });
  if (currentBill) {
    const [year, monthNumber] = currentMonth.split('-').map(Number);
    const monthStart = new Date(Date.UTC(year, monthNumber - 1, 1));
    const monthEnd = new Date(Date.UTC(year, monthNumber, 0, 23, 59, 59, 999));
    let invoiceSequence = 900;
    for (const entry of roomEntries) {
      const occupants = tenants.filter((tenant) => {
        if (String(tenant.roomId) !== String(entry.roomId) || tenant.isActive === false)
          return false;
        const moveIn = tenant.moveInDate ? new Date(tenant.moveInDate) : null;
        const moveOut = tenant.moveOutDate ? new Date(tenant.moveOutDate) : null;
        return (!moveIn || moveIn <= monthEnd) && (!moveOut || moveOut >= monthStart);
      });
      if (!occupants.length) continue;
      const share = Math.round((entry.amount / occupants.length) * 100) / 100;
      for (const tenant of occupants) {
        const existingInvoice = await db
          .collection('invoices')
          .findOne({ tenantId: tenant._id, month: currentMonth });
        const existingItems = existingInvoice?.lineItems ?? [];
        const otherItems = existingItems.filter((item) => {
          const text = String(item.description ?? '').toLowerCase();
          if (text === 'other charges' || text === 'other charge') return false;
          return !text.includes('electricity') && !text.includes('rent');
        });
        const rentAmount = Number(tenant.monthlyRent ?? 0);
        const otherCharges = otherItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const lineItems = [
          { description: `Room Rent - ${currentMonth}`, type: 'rent', amount: rentAmount },
          ...otherItems.map((item) => ({ ...item, type: item.type ?? 'other' })),
          {
            description: `Electricity Charges - ${currentMonth}`,
            type: 'electricity',
            amount: share,
          },
        ];
        const totalAmount = Math.round((rentAmount + otherCharges + share) * 100) / 100;
        const status = existingInvoice?.status === 'paid' ? 'partial' : 'sent';
        let invoiceNumber = existingInvoice?.invoiceNumber;
        if (!invoiceNumber) {
          const prefix = `INV-${currentMonth.replace('-', '')}-`;
          for (let sequence = 1; sequence < 1000; sequence += 1) {
            const candidate = `${prefix}${String(sequence).padStart(3, '0')}`;
            const taken = await db.collection('invoices').findOne({ invoiceNumber: candidate });
            if (!taken) {
              invoiceNumber = candidate;
              break;
            }
          }
        }
        invoiceSequence += 1;
        await db.collection('invoices').updateOne(
          { tenantId: tenant._id, month: currentMonth },
          {
            $set: {
              invoiceNumber,
              tenantId: tenant._id,
              month: currentMonth,
              lineItems,
              rentAmount,
              electricityAmount: share,
              electricityBillId: currentBill._id,
              otherCharges,
              totalAmount,
              outstandingBalance: totalAmount,
              dueDate: existingInvoice?.dueDate ?? new Date(`${currentMonth}-05T00:00:00.000Z`),
              status,
              cancelledBy: null,
              cancelledAt: null,
              updatedAt: now,
            },
            $setOnInsert: { generatedAt: now, createdAt: now },
          },
          { upsert: true },
        );
      }
    }
  }

  const lowProofPayments = await db
    .collection('payments')
    .find({ month: currentMonth, amount: { $lte: 1 }, status: { $ne: 'cancelled' } })
    .project({ _id: 1 })
    .toArray();
  const lowProofPaymentIds = lowProofPayments.map((payment) => String(payment._id));
  await db.collection('payments').updateMany(
    { month: currentMonth, amount: { $lte: 1 }, status: { $ne: 'cancelled' } },
    {
      $set: {
        status: 'cancelled',
        voidedAt: now,
        voidReason: 'Proof payment of one rupee kept out of capture money state',
        updatedAt: now,
      },
    },
  );
  if (lowProofPaymentIds.length > 0) {
    await db.collection('notifications').updateMany(
      { 'data.paymentId': { $in: lowProofPaymentIds }, archivedAt: null },
      {
        $set: {
          archivedAt: now,
          archiveReason: 'Proof payment of one rupee voided out of capture money state',
          updatedAt: now,
        },
      },
    );
  }

  // Payment rows in the capture house are written directly for proof, so the
  // invoice rows they settle must be reconciled here just as the product's
  // payment transitions reconcile them. A partially settled invoice may not
  // keep saying it is merely sent.
  for (const invoice of await db
    .collection('invoices')
    .find({ status: { $ne: 'cancelled' } })
    .toArray()) {
    const invoiceIdText = String(invoice._id);
    const settledPayments = await db
      .collection('payments')
      .find({ invoiceId: { $in: [invoice._id, invoiceIdText] }, status: 'paid' })
      .toArray();
    const paidAmount = settledPayments.reduce(
      (sum, payment) => sum + (Number(payment.amount) || 0),
      0,
    );
    const total = Number(invoice.totalAmount ?? 0);
    const balance = Math.max(0, Math.round((total - paidAmount) * 100) / 100);
    const status = paidAmount > 0 ? (balance <= 0.001 ? 'paid' : 'partial') : invoice.status;
    await db
      .collection('invoices')
      .updateOne(
        { _id: invoice._id },
        { $set: { status, outstandingBalance: balance, updatedAt: now } },
      );
  }

  const [currentYear, currentMonthNumber] = currentMonth.split('-').map(Number);
  const previousMonthYear = currentMonthNumber === 1 ? currentYear - 1 : currentYear;
  const previousMonthNumber = currentMonthNumber === 1 ? 12 : currentMonthNumber - 1;
  const previousMonth = `${previousMonthYear}-${String(previousMonthNumber).padStart(2, '0')}`;
  const previousEntries = billedRooms.map((room, index) => {
    const units = 38 + index * 6;
    const ratePerUnit = 9;
    const previousReading = 1120 + index * 130;
    return {
      roomId: room._id,
      previousReading,
      currentReading: previousReading + units,
      unitsConsumed: units,
      ratePerUnit,
      amount: units * ratePerUnit,
    };
  });
  const previousTotal = previousEntries.reduce((sum, row) => sum + row.amount, 0);
  await db.collection('electricitybills').updateOne(
    { month: previousMonth },
    {
      $set: {
        month: previousMonth,
        totalBillAmount: previousTotal,
        computedRoomTotal: previousTotal,
        variance: 0,
        varianceReason: '',
        roomEntries: previousEntries,
        status: 'distributed',
        notes: 'Meter reading for last month',
        archivedAt: null,
        billImageUrl: 'https://res.cloudinary.com/demo/image/upload/multi_page_pdf.pdf',
        billImagePublicId: 'electricity/capture/previous-month-bill',
      },
    },
    { upsert: true },
  );

  const nextMonthYear = currentMonthNumber === 12 ? currentYear + 1 : currentYear;
  const nextMonthNumber = currentMonthNumber === 12 ? 1 : currentMonthNumber + 1;
  const nextMonth = `${nextMonthYear}-${String(nextMonthNumber).padStart(2, '0')}`;
  const draftEntries = roomEntries.map((entry) => ({ ...entry }));
  const draftTotal = draftEntries.reduce((sum, row) => sum + row.amount, 0);
  await db.collection('electricitybills').updateOne(
    { month: nextMonth },
    {
      $set: {
        month: nextMonth,
        totalBillAmount: draftTotal,
        computedRoomTotal: draftTotal,
        variance: 0,
        varianceReason: '',
        roomEntries: draftEntries,
        status: 'draft',
        notes: 'Draft meter reading prepared for the next billing cycle',
        archivedAt: null,
        billImageUrl: 'https://res.cloudinary.com/demo/image/upload/sample_pdf.pdf',
        billImagePublicId: 'electricity/capture/draft-month-bill',
        previousBillImages: [
          {
            url: 'https://res.cloudinary.com/demo/image/upload/multi_page_pdf.pdf',
            publicId: 'electricity/capture/draft-superseded-bill',
            archivedAt: now,
            archiveReason: 'Superseded by the clearer bill document',
          },
        ],
      },
    },
    { upsert: true },
  );
}

inserted.enquiries = (await ensure(
  'enquiries',
  { name: 'Ishita Verma' },
  {
    name: 'Ishita Verma',
    phone: '+910000000071',
    email: 'ishita.verma@example.com',
    message: 'Asking about a twin-sharing room for next month',
    status: 'new',
    source: 'phone_call',
    notes: '',
    archivedAt: null,
    archivedBy: null,
    archiveReason: '',
  },
))
  ? 1
  : 0;

// Capture proof cannot show a billing month before the stay it bills. Keep the
// money rows and correct the stay boundary backwards to the earliest invoice.
{
  const invoiceRows = await db
    .collection('invoices')
    .find({ month: /^\d{4}-\d{2}$/ })
    .toArray();
  const earliestByTenant = new Map();
  for (const invoice of invoiceRows) {
    const key = String(invoice.tenantId ?? '');
    if (!key) continue;
    if (!earliestByTenant.has(key) || invoice.month < earliestByTenant.get(key)) {
      earliestByTenant.set(key, invoice.month);
    }
  }
  for (const [tenantId, month] of earliestByTenant) {
    const tenantObjectId = ObjectId.isValid(tenantId) ? new ObjectId(tenantId) : tenantId;
    const tenant = await db.collection('tenants').findOne({ _id: tenantObjectId });
    if (!tenant?.moveInDate) continue;
    const moveIn = new Date(tenant.moveInDate);
    const moveInMonth = `${moveIn.getUTCFullYear()}-${String(moveIn.getUTCMonth() + 1).padStart(2, '0')}`;
    if (month < moveInMonth) {
      const correctedMoveIn = new Date(`${month}-01T00:00:00.000Z`);
      await db.collection('tenants').updateOne(
        { _id: tenant._id },
        {
          $set: {
            moveInDate: correctedMoveIn,
            createdAt: correctedMoveIn,
            updatedAt: now,
          },
        },
      );
      await db
        .collection('users')
        .updateOne(
          { _id: tenant.userId },
          { $set: { createdAt: correctedMoveIn, updatedAt: now } },
        );
    }
  }
}

// Assets in fixture data predate the write path's audit hook. Give each live
// fixture asset the create entry its detail page says exists, without touching
// the asset itself.
{
  const adminUser = await db.collection('users').findOne({ role: 'admin' });
  if (adminUser) {
    const liveAssets = await db.collection('assets').find({ archivedAt: null }).toArray();
    for (const asset of liveAssets) {
      const exists = await db.collection('auditlogs').findOne({
        action: 'create',
        resource: 'asset',
        resourceId: String(asset._id),
      });
      if (!exists) {
        await db.collection('auditlogs').insertOne({
          userId: adminUser._id,
          action: 'create',
          resource: 'asset',
          resourceId: String(asset._id),
          details: { name: asset.name, category: asset.category, quantity: asset.quantity },
          timestamp: asset.createdAt ?? now,
          createdAt: asset.createdAt ?? now,
          updatedAt: asset.createdAt ?? now,
        });
      }
    }
  }
}

// A completed attendance row was not written before the departure it carries.
// Stamp direct fixture rows at the later of their check-in and check-out.
await db.collection('attendancerecords').updateMany({ checkOutTime: { $ne: null } }, [
  {
    $set: {
      createdAt: {
        $cond: [{ $gt: ['$checkOutTime', '$createdAt'] }, '$checkOutTime', '$createdAt'],
      },
      updatedAt: {
        $cond: [{ $gt: ['$checkOutTime', '$updatedAt'] }, '$checkOutTime', '$updatedAt'],
      },
    },
  },
]);

console.log(
  JSON.stringify(
    {
      archived,
      inserted,
      normalizedNotifications,
      fixtureUsers: fixtureUserIds.length,
      fixtureTenants: fixtureTenantIds.length,
    },
    null,
    2,
  ),
);
await client.close();
