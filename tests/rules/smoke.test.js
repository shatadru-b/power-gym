import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import fs from 'fs';

import http from 'http';

// Workaround for Node 18+ undici fetch socket closed issues with emulators
global.fetch = async function(url, options = {}) {
  return new Promise((resolve, reject) => {
    const urlObj = typeof url === 'string' ? new URL(url) : url;
    const reqOptions = {
      method: options.method || 'GET',
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      headers: {
        ...options.headers,
        'Connection': 'close'
      }
    };
    let bodyData = options.body;
    if (bodyData) {
      reqOptions.headers['Content-Length'] = Buffer.byteLength(bodyData);
    }
    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          text: async () => data,
          json: async () => JSON.parse(data)
        });
      });
    });
    req.on('error', reject);
    if (bodyData) req.write(bodyData);
    req.end();
  });
};

describe('Firestore security rules', () => {
  let testEnv;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'power-gym-app-c10b3',
      firestore: {
        host: '127.0.0.1',
        port: 8080,
        rules: fs.readFileSync('firestore.rules', 'utf8'),
      },
    });
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    if (testEnv) {
      await testEnv.clearFirestore();
    }
  });

  it('allows a superuser to read and write audit logs', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const adminDb = context.firestore();
      await setDoc(doc(adminDb, 'users/alice'), {
        role: 'superuser',
        gymId: 'gym123',
      });
    });

    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const logRef = doc(aliceDb, 'audit_log/log1');

    await assertSucceeds(setDoc(logRef, {
      action: 'test_action',
      timestamp: new Date().toISOString(),
    }));

    await assertSucceeds(getDoc(logRef));
  });

  it('denies an unauthenticated user to read audit logs', async () => {
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    const logRef = doc(unauthDb, 'audit_log/log1');

    await assertFails(getDoc(logRef));
  });
});
