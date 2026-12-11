// Nënshkrimi i përditësimeve (Ed25519).
//
// Çelësi privat qëndron VETËM te Mac-u që ndërton instaluesin (~/.hegart-media-hub/update-signing-key.pem).
// Programi në PC dhe serveri qendror kanë vetëm çelësin publik më poshtë: edhe nëse dikush merr
// llogarinë admin ose vetë serverin qendror, nuk mund të dërgojë një instalues të vetin te PC-të.
//
// Skedari kopjohet i njëjtë te central/update-sign.js — mbaji të dy njësoj.
const crypto = require('crypto');

const PUBLIC_KEY_DER = 'MCowBQYDK2VwAyEAre8R1E2zadTVZA6U8ovpMTAu1c6XfWRkmDgMKTYPD3k=';
const publicKey = crypto.createPublicKey({ key: Buffer.from(PUBLIC_KEY_DER, 'base64'), format: 'der', type: 'spki' });

/** Mesazhi që nënshkruhet: lidh versionin me përmbajtjen e saktë të instaluesit. */
const message = (version, sha256) => Buffer.from(`HEGART-MEDIA-HUB-UPDATE\n${version}\n${String(sha256).toLowerCase()}`);

function verify(version, sha256, sig) {
  try {
    const s = Buffer.from(String(sig || ''), 'base64');
    if (s.length !== 64) return false;
    return crypto.verify(null, message(version, sha256), publicKey, s);
  } catch {
    return false;
  }
}

/** Vetëm për ndërtimin (build): privateKeyPem lexohet nga Mac-u. */
function sign(version, sha256, privateKeyPem) {
  return crypto.sign(null, message(version, sha256), crypto.createPrivateKey(privateKeyPem)).toString('base64');
}

module.exports = { verify, sign, message, PUBLIC_KEY_DER };
