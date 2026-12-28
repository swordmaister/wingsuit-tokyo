export interface MimeChoice { mime: string; ext: string }

export function pickMime(): MimeChoice | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const cands: MimeChoice[] = [
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  return cands.find(c => MediaRecorder.isTypeSupported(c.mime)) ?? null;
}

export class Recorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private choice: MimeChoice | null = null;
  private t0 = 0;
  get active() { return this.rec?.state === 'recording'; }
  get elapsed() { return this.active ? (performance.now() - this.t0) / 1000 : 0; }
  get mimeLabel() { return this.choice?.mime ?? ''; }

  start(canvas: HTMLCanvasElement) {
    if (this.active) return;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) throw new Error('このブラウザは動画録画(MediaRecorder)に対応していません');
    this.choice = pickMime();
    if (!this.choice) throw new Error('対応する動画コーデックが見つかりません');
    const stream = canvas.captureStream(60);
    this.chunks = [];
    this.rec = new MediaRecorder(stream, { mimeType: this.choice.mime, videoBitsPerSecond: 12_000_000 });
    this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.rec.start(500);
    this.t0 = performance.now();
  }

  /** 停止してBlobを返す */
  stop(): Promise<{ blob: Blob; ext: string }> {
    return new Promise((resolve, reject) => {
      const rec = this.rec;
      if (!rec || rec.state === 'inactive') { reject(new Error('録画していません')); return; }
      const ext = this.choice!.ext, type = this.choice!.mime.split(';')[0];
      rec.onstop = () => {
        rec.stream.getTracks().forEach(t => t.stop());
        this.rec = null;
        resolve({ blob: new Blob(this.chunks, { type }), ext });
      };
      rec.onerror = (e) => reject(e);
      rec.stop();
    });
  }

  static download(blob: Blob, ext: string) {
    const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
    const name = `wingsuit-tokyo-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    return name;
  }
}
