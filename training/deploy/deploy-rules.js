// Publishes training/firestore.rules to Firebase (run by .github/workflows/training-rules.yml).
// Needs the secret FIREBASE_SERVICE_ACCOUNT (the JSON key from Firebase → Project settings → Service accounts).
const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");

const raw = process.env.FIREBASE_SERVICE_ACCOUNT || "";
if (!raw.trim()) {
  console.log("FIREBASE_SERVICE_ACCOUNT secret is missing: rules were NOT published.");
  process.exit(0);
}
let key;
try { key = JSON.parse(raw); } catch (e) {
  console.error("FIREBASE_SERVICE_ACCOUNT is not valid JSON (copy the whole file, from { to }).");
  process.exit(1);
}
admin.initializeApp({ credential: admin.credential.cert(key), projectId: key.project_id });
const source = fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8");
admin.securityRules().releaseFirestoreRulesetFromSource(source)
  .then((r) => console.log("Rules published to " + key.project_id + ": " + r.name))
  .catch((e) => { console.error("Publishing failed:", e.message); process.exit(1); });
