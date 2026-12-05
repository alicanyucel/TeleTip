import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = (__ENV.BASE_URL || 'https://localhost:7139').replace(/\/+$/, '');
const remoteTargetAcknowledgement = 'I_HAVE_AUTHORIZATION';
const isLocalTarget = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(BASE_URL);

if (!isLocalTarget && __ENV.ALLOW_REMOTE_TARGET !== remoteTargetAcknowledgement) {
  throw new Error(`Refusing non-local load-test target ${BASE_URL}. Set ALLOW_REMOTE_TARGET=${remoteTargetAcknowledgement} only for an authorized test environment.`);
}

const endpointDefinitions = [
  { path: '/health' },
  { path: '/metrics' },
  { path: '/swagger/v1/swagger.json' },
  { path: '/api/subscriptions/plans' },
  { path: '/api/telecare/patients', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/patients/{PATIENT_ID}', token: 'PATIENT_TOKEN', ids: ['PATIENT_ID'] },
  { path: '/api/telecare/doctors', token: 'PATIENT_TOKEN' },
  { path: '/api/telecare/doctors/{DOCTOR_ID}', token: 'PATIENT_TOKEN', ids: ['DOCTOR_ID'] },
  { path: '/api/telecare/consultations', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/consultations/{CONSULTATION_ID}', token: 'DOCTOR_TOKEN', ids: ['CONSULTATION_ID'] },
  { path: '/api/telecare/devices', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/devices/{DEVICE_ID}', token: 'DOCTOR_TOKEN', ids: ['DEVICE_ID'] },
  { path: '/api/telecare/measurements', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/measurements/{MEASUREMENT_ID}', token: 'DOCTOR_TOKEN', ids: ['MEASUREMENT_ID'] },
  { path: '/api/telecare/prescriptions', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/prescriptions/{PRESCRIPTION_ID}', token: 'DOCTOR_TOKEN', ids: ['PRESCRIPTION_ID'] },
  { path: '/api/telecare/prescriptions/{PRESCRIPTION_ID}/signature', token: 'DOCTOR_TOKEN', ids: ['PRESCRIPTION_ID'] },
  { path: '/api/telecare/reports', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/reports/{REPORT_ID}', token: 'DOCTOR_TOKEN', ids: ['REPORT_ID'] },
  { path: '/api/telecare/reports/{REPORT_ID}/signature', token: 'DOCTOR_TOKEN', ids: ['REPORT_ID'] },
  { path: '/api/telecare/analyses', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/analyses/{ANALYSIS_ID}', token: 'DOCTOR_TOKEN', ids: ['ANALYSIS_ID'] },
  { path: '/api/telecare/notifications', token: 'DOCTOR_TOKEN' },
  { path: '/api/telecare/notifications/{NOTIFICATION_ID}', token: 'DOCTOR_TOKEN', ids: ['NOTIFICATION_ID'] },
  { path: '/api/telecare/chat-messages?consultationId={CONSULTATION_ID}&page=1&pageSize=10', token: 'DOCTOR_TOKEN', ids: ['CONSULTATION_ID'] },
  { path: '/api/telecare/chat-messages/{CHAT_MESSAGE_ID}', token: 'DOCTOR_TOKEN', ids: ['CHAT_MESSAGE_ID'] },
  { path: '/api/telecare/ice-servers?consultationId={CONSULTATION_ID}', token: 'DOCTOR_TOKEN', ids: ['CONSULTATION_ID'] },
  { path: '/api/iot/devices', token: 'DOCTOR_TOKEN' },
  { path: '/api/iot/devices/{DEVICE_ID}', token: 'DOCTOR_TOKEN', ids: ['DEVICE_ID'] },
  { path: '/api/iot/devices/{DEVICE_ID}/measurements?page=1&pageSize=10', token: 'DOCTOR_TOKEN', ids: ['DEVICE_ID'] },
  { path: '/api/iot/devices/{DEVICE_ID}/measurements/{MEASUREMENT_ID}', token: 'DOCTOR_TOKEN', ids: ['DEVICE_ID', 'MEASUREMENT_ID'] },
  { path: '/api/dashboard/summary', token: 'DOCTOR_TOKEN' },
  { path: '/api/care-conferences', token: 'DOCTOR_TOKEN' },
  { path: '/api/care-conferences/{CARE_CONFERENCE_ID}', token: 'DOCTOR_TOKEN', ids: ['CARE_CONFERENCE_ID'] },
  { path: '/api/dicom', token: 'DOCTOR_TOKEN' },
  { path: '/api/dicom/{DICOM_STUDY_ID}', token: 'DOCTOR_TOKEN', ids: ['DICOM_STUDY_ID'] },
  { path: '/api/dicom/{DICOM_STUDY_ID}/download', token: 'DOCTOR_TOKEN', ids: ['DICOM_STUDY_ID'], optional: 'INCLUDE_DICOM_DOWNLOAD' },
  { path: '/api/radiology/orders', token: 'DOCTOR_TOKEN' },
  { path: '/api/radiology/worklist', token: 'DOCTOR_TOKEN' },
  { path: '/api/radiology/orders/{RADIOLOGY_ORDER_ID}', token: 'DOCTOR_TOKEN', ids: ['RADIOLOGY_ORDER_ID'] },
  { path: '/api/radiology/reports', token: 'DOCTOR_TOKEN' },
  { path: '/api/radiology/reports/{RADIOLOGY_REPORT_ID}', token: 'DOCTOR_TOKEN', ids: ['RADIOLOGY_REPORT_ID'] },
  { path: '/api/radiology/reports/{RADIOLOGY_REPORT_ID}/verify', token: 'DOCTOR_TOKEN', ids: ['RADIOLOGY_REPORT_ID'] },
  { path: '/api/privacy/export', token: 'PATIENT_TOKEN' },
  { path: '/api/privacy/requests', token: 'PATIENT_TOKEN' },
  { path: '/api/subscriptions/current', token: 'DOCTOR_TOKEN' },
  { path: '/api/products', token: 'DOCTOR_TOKEN' },
  { path: '/api/products/{PRODUCT_ID}', token: 'DOCTOR_TOKEN', ids: ['PRODUCT_ID'] },
  { path: '/api/emergency/incidents/open', token: 'DOCTOR_TOKEN' },
  { path: '/api/emergency/tracking/live', token: 'DOCTOR_TOKEN' },
  { path: '/api/emergency/incidents/mine', token: 'DOCTOR_TOKEN' },
  { path: '/api/emergency/incidents/{INCIDENT_ID}', token: 'PATIENT_TOKEN', ids: ['INCIDENT_ID'] },
  { path: '/api/emergency/incidents/{INCIDENT_ID}/locations', token: 'PATIENT_TOKEN', ids: ['INCIDENT_ID'] },
  { path: '/api/emergency/incidents/{INCIDENT_ID}/events', token: 'PATIENT_TOKEN', ids: ['INCIDENT_ID'] },
  { path: '/api/emergency/incidents/{INCIDENT_ID}/response-recommendation', token: 'DOCTOR_TOKEN', ids: ['INCIDENT_ID'] },
  { path: '/api/emergency/incidents/{INCIDENT_ID}/patient-emergency-profile', token: 'DOCTOR_TOKEN', ids: ['INCIDENT_ID'], optional: 'INCLUDE_EMERGENCY_AUDIT_READS' },
  { path: '/api/emergency/incidents/{INCIDENT_ID}/handoff-report', token: 'DOCTOR_TOKEN', ids: ['INCIDENT_ID'], optional: 'INCLUDE_EMERGENCY_AUDIT_READS' },
  { path: '/api/emergency/operations/metrics?days=7', token: 'DOCTOR_TOKEN' },
  { path: '/api/emergency/ambulances', token: 'DOCTOR_TOKEN' },
];

const endpoints = endpointDefinitions.filter((endpoint) => {
  const missingId = (endpoint.ids || []).some((id) => !__ENV[id]);
  const missingToken = endpoint.token && !__ENV[endpoint.token];
  const disabledOptional = endpoint.optional && __ENV[endpoint.optional] !== 'true';
  return !missingId && !missingToken && !disabledOptional;
});

const skippedEndpoints = endpointDefinitions.filter((endpoint) => !endpoints.includes(endpoint));
if (skippedEndpoints.length > 0) {
  console.info(`Skipping endpoints without required credentials, resource IDs, or opt-in flags: ${skippedEndpoints.map((endpoint) => endpoint.path).join(', ')}`);
}

const scenarios = {
  smoke: {
    executor: 'shared-iterations',
    vus: 1,
    iterations: 1,
    maxDuration: '20s',
    exec: 'smoke',
  },
};

if (endpoints.some((endpoint) => endpoint.token)) {
  scenarios.authenticated_read_load = {
    executor: 'ramping-vus',
    startVUs: 1,
    startTime: '2s',
    stages: [
      { duration: '10s', target: 2 },
      { duration: '60s', target: 3 },
      { duration: '10s', target: 0 },
    ],
    gracefulRampDown: '5s',
    exec: 'authenticatedReadLoad',
  };
}

export const options = {
  scenarios,
  discardResponseBodies: true,
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export function smoke() {
  const response = http.get(`${BASE_URL}/health`, { tags: { suite: 'smoke' } });
  check(response, {
    'GET /health returns 200': (result) => result.status === 200,
  });
}

export function authenticatedReadLoad() {
  if (endpoints.length === 0) {
    sleep(2.5);
    return;
  }

  const endpoint = endpoints[((__ITER * 3) + __VU - 1) % endpoints.length];
  const params = {
    tags: { suite: 'authenticated-read', endpoint: endpoint.path },
  };
  if (endpoint.token) {
    params.headers = { Authorization: `Bearer ${__ENV[endpoint.token]}` };
  }

  const path = endpoint.ids
    ? endpoint.ids.reduce((value, id) => value.replace(`{${id}}`, encodeURIComponent(__ENV[id])), endpoint.path)
    : endpoint.path;
  const response = http.get(`${BASE_URL}${path}`, params);
  check(response, {
    [`GET ${endpoint.path} returns 200`]: (result) => result.status === 200,
  });

  sleep(2.5);
}
