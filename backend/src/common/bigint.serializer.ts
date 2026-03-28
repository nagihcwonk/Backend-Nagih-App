export function setupBigIntSerializer() {
  (BigInt.prototype as any).toJSON = function () {
    return Number(this);
  };
}