#!/usr/bin/env bash
# Creates a private certificate authority for the spike and a certificate for
# this laptop's address on the local network. Keys stay outside the repository.
#
# The authority is limited by name constraints to localhost, 192.168.0.0/16
# (home networks, Android hotspots) and 172.20.10.0/28 (iPhone hotspots), so
# even if its key leaked it could not impersonate public sites. Run the script
# again with the new address after changing network; the authority is kept.
# Both certificates expire after 30 days. Remove the authority from the phones
# after the spike.
#
# Usage: spike/certs.sh 192.168.1.20
set -euo pipefail

ip="${1:?usage: certs.sh <laptop LAN IPv4 address>}"
dir="${QREW_SPIKE_CA_DIR:-$HOME/.local/share/qrew-spike-ca}"
mkdir -p "$dir"
chmod 700 "$dir"
cd "$dir"

if [[ ! -f ca.key ]]; then
  openssl req -x509 -new -nodes -days 30 \
    -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
    -keyout ca.key -out ca.crt \
    -subj "/CN=Qrew spike local CA (private addresses only)" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -addext "nameConstraints=critical,permitted;IP:192.168.0.0/255.255.0.0,permitted;IP:172.20.10.0/255.255.255.240,permitted;IP:127.0.0.1/255.255.255.255,permitted;DNS:localhost"
  chmod 600 ca.key
fi

openssl req -new -nodes -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
  -keyout server.key -out server.csr -subj "/CN=Qrew spike server"
cat > server.ext <<EXT
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature
extendedKeyUsage=serverAuth
subjectAltName=IP:$ip,IP:127.0.0.1,DNS:localhost
EXT
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -days 30 -out server.crt -extfile server.ext
chmod 600 server.key
rm -f server.csr server.ext

# Public copy of the authority, the only file the phones download.
mkdir -p public
cp ca.crt public/qrew-spike-ca.crt
openssl x509 -in ca.crt -outform der -out public/qrew-spike-ca.cer

openssl verify -CAfile ca.crt server.crt
echo "Authority SHA-256 fingerprint (check it on the phone):"
openssl x509 -in ca.crt -noout -fingerprint -sha256
echo "Files in $dir"
