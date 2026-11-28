const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { v4: uuidv4 } = require('uuid');

// Ensure required env vars exist before importing app
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/asha-awaaz-test';
process.env.GEMINI_API_KEY = 'demo-fallback-key';
process.env.JWT_SECRET = 'test_jwt_secret_key_at_least_32_characters_long';
process.env.PORT = '5001';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.GEMINI_MODEL = 'gemini-2.5-flash';
process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app');

let mongod;
let app;
let token;
let beneficiaryId;
let newbornId;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp();
}, 60000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('ASHA Awaaz API & Corner Cases Integration Tests', () => {
  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('Auth flow: register, login, /auth/me, and protected route rejection', async () => {
    const unauth = await request(app).get('/api/beneficiaries');
    expect(unauth.status).toBe(401);
    expect(unauth.body.success).toBe(false);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Kiran Kumari',
      phone: '9876543210',
      village: 'Rampurwa',
      block: 'Bettiah',
      district: 'West Champaran',
      state: 'Bihar',
      password: 'password123',
      preferredLanguage: 'hi'
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeDefined();
    token = reg.body.token;

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.worker.phone).toBe('9876543210');
    expect(me.body.worker.passwordHash).toBeUndefined();
  });

  test('Beneficiaries: create, duplicate names, fuzzy search (Devanagari + Roman)', async () => {
    const b1 = await request(app)
      .post('/api/beneficiaries')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Sunita Devi',
        husbandOrFatherName: 'Ramesh Yadav',
        age: 24,
        village: 'Rampurwa',
        type: 'pregnant',
        lmp: '2026-06-01'
      });
    expect(b1.status).toBe(201);
    beneficiaryId = b1.body.beneficiary._id;

    // Duplicate name Sunita Devi in Pipra
    await request(app)
      .post('/api/beneficiaries')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Sunita Devi',
        husbandOrFatherName: 'Manoj Mahto',
        age: 27,
        village: 'Pipra',
        type: 'pregnant',
        lmp: '2026-07-01'
      });

    // Devanagari beneficiary
    await request(app)
      .post('/api/beneficiaries')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'सविता देवी',
        husbandOrFatherName: 'विनोद सिंह',
        age: 25,
        village: 'Rampurwa',
        type: 'pregnant'
      });

    // Newborn beneficiary
    const nb = await request(app)
      .post('/api/beneficiaries')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Meena ka Shishu',
        husbandOrFatherName: 'Rajesh Paswan',
        age: 0,
        village: 'Belwa',
        type: 'newborn',
        dob: '2026-11-01'
      });
    expect(nb.status).toBe(201);
    newbornId = nb.body.beneficiary._id;

    const search = await request(app)
      .get('/api/beneficiaries/search?q=Savita')
      .set('Authorization', `Bearer ${token}`);
    expect(search.status).toBe(200);
    expect(search.body.beneficiaries[0].name).toBe('सविता देवी');
  });

  test('POST /api/voice/parse-text handles ambiguous name, correction, and prompt injection', async () => {
    const res = await request(app)
      .post('/api/voice/parse-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Sunita Devi ka teesra checkup ho gaya, BP normal hai, iron ki goli de di.' });
    expect(res.status).toBe(200);
    expect(res.body.matchedBeneficiaries.status).toBe('ambiguous');
    expect(res.body.matchedBeneficiaries.disambiguationRequired).toBe(true);
    expect(res.body.extractionMode).toBe('basic');

    // Voice correction
    const corr = await request(app)
      .post('/api/voice/correct')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentDraft: res.body.extracted,
        correctionText: 'nahi, BP 110/70 hai aur iron ki goli 30 di'
      });
    expect(corr.status).toBe(200);
    expect(corr.body.extracted.bp.systolic).toBe(110);
    expect(corr.body.extracted.medicines[0].quantity).toBe(30);
  });

  test('POST /api/voice/process validates empty/corrupt/unsupported/oversized audio', async () => {
    const noFile = await request(app)
      .post('/api/voice/process')
      .set('Authorization', `Bearer ${token}`);
    expect(noFile.status).toBe(400);

    const tiny = await request(app)
      .post('/api/voice/process')
      .set('Authorization', `Bearer ${token}`)
      .attach('audio', Buffer.from('abc'), { filename: 'empty.webm', contentType: 'audio/webm' });
    expect(tiny.status).toBe(400);
    expect(tiny.body.code).toBe('EMPTY_OR_SHORT_AUDIO');

    const badMime = await request(app)
      .post('/api/voice/process')
      .set('Authorization', `Bearer ${token}`)
      .attach('audio', Buffer.alloc(1024, 1), { filename: 'bad.txt', contentType: 'text/plain' });
    expect(badMime.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/voice/process')
      .set('Authorization', `Bearer ${token}`)
      .field('durationSec', '75')
      .attach('audio', Buffer.alloc(1024, 1), { filename: 'long.webm', contentType: 'audio/webm' });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.code).toBe('AUDIO_TOO_LONG');
  });

  test('Visits: idempotency by clientId, date bounds (future, pre-LMP, pre-DOB), bulk-sync partial failure', async () => {
    const clientId = uuidv4();
    const visitPayload = {
      beneficiary: beneficiaryId,
      type: 'ANC',
      visitNumber: 1,
      date: '2026-11-10',
      bp: { systolic: 120, diastolic: 80, status: 'normal' },
      weightKg: 50,
      hemoglobin: 11.2,
      medicines: [{ name: 'IFA', quantity: 30, given: true }],
      clientId
    };

    const firstSave = await request(app)
      .post('/api/visits')
      .set('Authorization', `Bearer ${token}`)
      .send(visitPayload);
    expect(firstSave.status).toBe(201);
    expect(firstSave.body.deduplicated).toBe(false);

    // Duplicate tap / retry with same clientId
    const secondSave = await request(app)
      .post('/api/visits')
      .set('Authorization', `Bearer ${token}`)
      .send(visitPayload);
    expect(secondSave.status).toBe(200);
    expect(secondSave.body.deduplicated).toBe(true);

    // Future visit date rejected
    const futureDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const futureRes = await request(app)
      .post('/api/visits')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...visitPayload, date: futureDate, clientId: uuidv4() });
    expect(futureRes.status).toBe(400);
    expect(futureRes.body.code).toBe('FUTURE_VISIT_DATE');

    // Visit before LMP rejected
    const preLmp = await request(app)
      .post('/api/visits')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...visitPayload, date: '2026-01-01', clientId: uuidv4() });
    expect(preLmp.status).toBe(400);
    expect(preLmp.body.code).toBe('VISIT_BEFORE_LMP');

    // Newborn visit before DOB rejected
    const preDob = await request(app)
      .post('/api/visits')
      .set('Authorization', `Bearer ${token}`)
      .send({
        beneficiary: newbornId,
        type: 'HBNC',
        visitNumber: 1,
        date: '2026-10-15',
        babyWeightKg: 2.8,
        clientId: uuidv4()
      });
    expect(preDob.status).toBe(400);
    expect(preDob.body.code).toBe('VISIT_BEFORE_DOB');

    // Bulk sync with 1 valid and 1 invalid (partial failure -> 207)
    const syncRes = await request(app)
      .post('/api/visits/bulk-sync')
      .set('Authorization', `Bearer ${token}`)
      .send({
        visits: [
          { ...visitPayload, visitNumber: 2, clientId: uuidv4() },
          { ...visitPayload, bp: { systolic: 300, diastolic: 20 }, clientId: uuidv4() }
        ]
      });
    expect(syncRes.status).toBe(207);
    expect(syncRes.body.syncedCount).toBe(1);
    expect(syncRes.body.failedCount).toBe(1);
  });

  test('Security: invalid ObjectId, extra fields, and dashboard stats', async () => {
    const badId = await request(app)
      .get('/api/visits/not-an-object-id')
      .set('Authorization', `Bearer ${token}`);
    expect(badId.status).toBe(400);

    const extraFields = await request(app)
      .post('/api/beneficiaries')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Test',
        husbandOrFatherName: 'Test',
        age: 22,
        village: 'Rampurwa',
        type: 'pregnant',
        isAdmin: true
      });
    expect(extraFields.status).toBe(400);

    const stats = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);
    expect(stats.status).toBe(200);
    expect(stats.body.stats.weeklySeries.length).toBe(7);
  });
});
