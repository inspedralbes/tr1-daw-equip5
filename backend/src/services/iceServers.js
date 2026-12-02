import crypto from "node:crypto";

// Credenciales temporales para coturn en modo use-auth-secret
const TTL_SEGUNDOS = 3600;

export function buildIceServers(id = "anon") {
  const stun = { urls: "stun:stun.l.google.com:19302" };

  const { TURN_HOST, TURN_PORT, TURN_SECRET } = process.env;
  if (!TURN_HOST || !TURN_SECRET) return [stun];

  const expira = Math.floor(Date.now() / 1000) + TTL_SEGUNDOS;
  const username = `${expira}:${id}`;
  const credential = crypto
    .createHmac("sha1", TURN_SECRET)
    .update(username)
    .digest("base64");

  const turnUrl = `turn:${TURN_HOST}:${TURN_PORT || 3478}`;

  return [
    stun,
    {
      urls: [turnUrl, `${turnUrl}?transport=tcp`],
      username,
      credential,
    },
  ];
}
