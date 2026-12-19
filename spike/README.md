# Platform feasibility spike (throwaway)

Throwaway code for the platform feasibility spike. This branch is never
merged. The plan, protocol and results are in
`docs/platform/00-framing/spike.md` on `main`.

## Run

Every push to this branch deploys the page to the repository's GitHub
Pages site (`.github/workflows/spike-pages.yml`). Open it on each device.

To serve it from the laptop instead, with a private certificate authority
that every device must trust, from the repository root, with Docker:

```bash
spike/certs.sh 192.168.1.20   # the laptop's address on the local network
cd spike
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/work" -w /work qrew-devcontainer:local npm install
docker run --rm --name qrew-spike -u "$(id -u):$(id -g)" -e HOME=/tmp -p 8443:8443 \
  -v "$PWD:/work" -v "$HOME/.local/share/qrew-spike-ca:/certs:ro" -e SPIKE_CERT_DIR=/certs \
  -w /work qrew-devcontainer:local npx vite
```

Then open `https://<laptop address>:8443/` on each device. The public
certificate of the authority, to install on the devices, is in
`~/.local/share/qrew-spike-ca/public/`.

## What the page does

- First QR handshake: the offer is a URL with the reduced offer in its
  fragment (`#o=`), so a phone camera app can open it; the answer is the
  reduced answer alone. See `src/sdp.js` for the reduced form, with a fallback
  to the full SDP, deflated.
- Forwarded handshakes: when a participant learns of another one through a
  link, the one with the smaller ID sends an offer through the participant
  they share.
- Heartbeats every second on each link, with round trip and longest gap.
- Load test: 6 extra links plus the existing one, 10 messages per second each.
- Log of every event, kept across reloads, sent to the other devices and
  downloaded as JSON.
