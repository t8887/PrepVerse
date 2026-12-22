import { float32ToWav } from '../wav';

function readStr(view: DataView, offset: number, len: number): string {
  let s = '';
  for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(offset + i));
  return s;
}

describe('float32ToWav', () => {
  it('produces a 44-byte header plus the sample data', () => {
    const samples = new Float32Array(100);
    const buf = float32ToWav(samples, 24000);
    expect(buf.byteLength).toBe(44 + 100 * 2); // 16-bit = 2 bytes per sample
  });

  it('writes correct RIFF/WAVE markers', () => {
    const buf = float32ToWav(new Float32Array(0), 24000);
    const view = new DataView(buf);
    expect(readStr(view, 0, 4)).toBe('RIFF');
    expect(readStr(view, 8, 4)).toBe('WAVE');
    expect(readStr(view, 12, 4)).toBe('fmt ');
    expect(readStr(view, 36, 4)).toBe('data');
  });

  it('encodes sample rate and PCM format in header', () => {
    const buf = float32ToWav(new Float32Array(0), 24000);
    const view = new DataView(buf);
    expect(view.getUint16(20, true)).toBe(1);     // PCM format
    expect(view.getUint16(22, true)).toBe(1);     // mono
    expect(view.getUint32(24, true)).toBe(24000); // sample rate
    expect(view.getUint16(34, true)).toBe(16);    // bits per sample
  });

  it('converts full-scale positive sample to near int16 max', () => {
    const samples = new Float32Array([1.0]);
    const buf = float32ToWav(samples, 24000);
    const view = new DataView(buf);
    expect(view.getInt16(44, true)).toBe(32767);
  });

  it('converts full-scale negative sample to int16 min', () => {
    const samples = new Float32Array([-1.0]);
    const buf = float32ToWav(samples, 24000);
    const view = new DataView(buf);
    expect(view.getInt16(44, true)).toBe(-32768);
  });

  it('converts zero to 0', () => {
    const samples = new Float32Array([0.0]);
    const buf = float32ToWav(samples, 24000);
    const view = new DataView(buf);
    expect(view.getInt16(44, true)).toBe(0);
  });

  it('clips values beyond -1..1', () => {
    const samples = new Float32Array([2.0, -2.0]);
    const buf = float32ToWav(samples, 24000);
    const view = new DataView(buf);
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
  });

  it('writes correct file size in RIFF header', () => {
    const samples = new Float32Array(10);
    const buf = float32ToWav(samples, 24000);
    const view = new DataView(buf);
    // File size field = total bytes - 8
    expect(view.getUint32(4, true)).toBe(buf.byteLength - 8);
  });
});
