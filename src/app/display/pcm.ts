// Oma's streamed voice is 16-bit little-endian mono PCM, in pieces that can split a sample.
export function pcmReader() {
  let carry: number | null = null;
  return (bytes: Uint8Array): Float32Array => {
    let all = bytes;
    if (carry !== null) {
      all = new Uint8Array(bytes.length + 1);
      all[0] = carry;
      all.set(bytes, 1);
    }
    const n = all.length >> 1;
    carry = all.length % 2 ? all[all.length - 1] : null;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = all[2 * i] | (all[2 * i + 1] << 8);
      out[i] = (v >= 0x8000 ? v - 0x10000 : v) / 0x8000;
    }
    return out;
  };
}
